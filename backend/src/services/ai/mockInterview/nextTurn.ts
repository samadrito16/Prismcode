import type { ModelRouter } from '../providers/router.js';
import type { AiMessage } from '../providers/types.js';
import {
  buildNextTurnPrompt,
  wrapUntrustedTag,
  type InterviewLevel,
  type InterviewType,
} from './prompts.js';
import {
  callGeminiJsonWithRetry,
  TurnDecisionSchema,
  type InterviewPlan,
  type LlmCallMetrics,
  type ParsedResume,
  type TurnDecision,
} from './schemas.js';

export interface NextTurnInput {
  role: string;
  level: InterviewLevel;
  interviewType: InterviewType;
  plan: InterviewPlan;
  currentQuestionIndex: number;
  followupsUsed: number;
  recentMessages: Array<{ role: 'interviewer' | 'candidate'; content: string }>;
  candidateAnswer: string;
  skipRequested?: boolean;
  parsedResume?: ParsedResume | null;
}

export interface NextTurnOutput {
  decision: TurnDecision;
  nextQuestionIndex: number;
  nextFollowupsUsed: number;
  shouldEnd: boolean;
  metrics: LlmCallMetrics | null;
}

export async function runNextTurnWithGemini(
  input: NextTurnInput,
  router: ModelRouter,
): Promise<NextTurnOutput> {
  const questions = input.plan.questions;
  const currentQ = questions[input.currentQuestionIndex];
  const isLastQuestion = input.currentQuestionIndex >= questions.length - 1;
  const nextQ = !isLastQuestion ? questions[input.currentQuestionIndex + 1] : undefined;

  // Code-enforced skip or exhausted plan
  if (!currentQ) {
    return {
      decision: {
        action: 'end_interview',
        message: 'Thank you for your time today. That wraps up all the questions I had planned for this interview.',
        reason: 'Plan exhausted',
      },
      nextQuestionIndex: input.currentQuestionIndex,
      nextFollowupsUsed: input.followupsUsed,
      shouldEnd: true,
      metrics: null,
    };
  }

  if (input.skipRequested) {
    if (isLastQuestion || !nextQ) {
      return {
        decision: {
          action: 'end_interview',
          message: 'No problem, we can wrap up here. Thank you for walking through your experience with me today.',
          reason: 'Candidate skipped final question',
        },
        nextQuestionIndex: input.currentQuestionIndex,
        nextFollowupsUsed: 0,
        shouldEnd: true,
        metrics: null,
      };
    }
    return {
      decision: {
        action: 'next_question',
        message: `No problem at all, let's move on. ${nextQ.text}`,
        reason: 'Candidate skipped current question',
      },
      nextQuestionIndex: input.currentQuestionIndex + 1,
      nextFollowupsUsed: 0,
      shouldEnd: false,
      metrics: null,
    };
  }

  const maxFollowups = currentQ.max_followups;
  const { system, user } = buildNextTurnPrompt({
    role: input.role,
    level: input.level,
    interviewType: input.interviewType,
    currentQuestionText: currentQ.text,
    currentPhase: currentQ.phase,
    whatGoodLooksLike: currentQ.what_good_looks_like,
    nextQuestionText: nextQ?.text,
    nextPhase: nextQ?.phase,
    followupsUsed: input.followupsUsed,
    maxFollowups,
    isLastQuestion,
    parsedResume: input.parsedResume,
  });

  // Include recent conversation window (last 12 messages) + current answer
  const dynamicMessages: AiMessage[] = [
    { role: 'user', content: user },
    ...input.recentMessages.slice(-12).map((m) => ({
      role: m.role === 'interviewer' ? ('assistant' as const) : ('user' as const),
      content: m.role === 'candidate' ? wrapUntrustedTag('candidate_answer', m.content) : m.content,
    })),
    {
      role: 'user',
      content: `Latest candidate answer:\n${wrapUntrustedTag('candidate_answer', input.candidateAnswer.slice(0, 4000))}`,
    },
  ];

  const { data, metrics } = await callGeminiJsonWithRetry(router, {
    tier: 'small',
    systemStaticPrefix: system,
    dynamicMessages,
    maxOutputTokens: 450,
    temperature: 0.7,
    schema: TurnDecisionSchema,
    label: 'interview turn',
  });

  // Enforce follow-up & question-cap invariants in code regardless of model output
  let action = data.action;
  let message = data.message;

  if (action === 'follow_up' && input.followupsUsed >= maxFollowups) {
    if (isLastQuestion || !nextQ) {
      action = 'end_interview';
      message = 'Thank you for sharing those details. That concludes our interview today, and your feedback report is being prepared.';
    } else {
      action = 'next_question';
      message = `Thanks for walking through that. Let's move to the next topic: ${nextQ.text}`;
    }
  }

  if (action === 'next_question' && (isLastQuestion || !nextQ)) {
    action = 'end_interview';
    message = 'Thank you for your thoughtful answers throughout this session. That wraps up our interview today.';
  }

  if (action === 'end_interview' && !isLastQuestion && nextQ) {
    // Do not let the model prematurely end a planned interview before reaching the final question
    action = 'next_question';
    message = `Got it, thank you. Moving on: ${nextQ.text}`;
  }

  if (action === 'follow_up') {
    return {
      decision: { action, message, reason: data.reason },
      nextQuestionIndex: input.currentQuestionIndex,
      nextFollowupsUsed: input.followupsUsed + 1,
      shouldEnd: false,
      metrics,
    };
  }

  if (action === 'next_question') {
    return {
      decision: { action, message, reason: data.reason },
      nextQuestionIndex: input.currentQuestionIndex + 1,
      nextFollowupsUsed: 0,
      shouldEnd: false,
      metrics,
    };
  }

  return {
    decision: { action: 'end_interview', message, reason: data.reason },
    nextQuestionIndex: input.currentQuestionIndex,
    nextFollowupsUsed: input.followupsUsed,
    shouldEnd: true,
    metrics,
  };
}
