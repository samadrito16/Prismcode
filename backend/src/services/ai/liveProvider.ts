import { GoogleGenAI, type LiveConnectParameters } from '@google/genai';
import { config } from '../../config.js';

export function connectGeminiLive(params: LiveConnectParameters) {
  return new GoogleGenAI({
    apiKey: config.ai.geminiApiKey, vertexai: false, httpOptions: { apiVersion: 'v1beta' },
  }).live.connect(params);
}

export const LIVE_LANGUAGE_INSTRUCTIONS = 'Preserve the original language in user transcriptions. Transcribe English speech in English, Bengali in Bengali, and Hindi in Hindi. Never translate the transcript. Reply in the dominant language of the latest user speech or typed request, even when it switches. Keep code and technical terms intact. Do not infer language from shared screens, code or earlier replies. If speech is unclear, ask the user to repeat it.';
export const MOCK_INTERVIEW_SPEECH_INSTRUCTIONS = 'Keep each spoken interviewer turn under 25 words when possible, except for a requested closing report. Ask one question at a time. If audio is garbled, clipped, or unintelligible, say “Sorry, I didn’t catch that. Could you say it again?” in the candidate’s language. Do not invent a transcript, grade the audio, or advance the interview after unclear speech.';
export const MOCK_INTERVIEW_OPENING = 'Begin the selected live mock interview format now, using the opening and speaker cues in your instructions.';
