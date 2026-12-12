import React from 'react';
import { INTERVIEWER_PERSONAS } from '../../lib/interview/personas';
import type { InterviewerPersonaId } from '../../types/interview';

interface InterviewerPersonaSelectorProps {
  value: InterviewerPersonaId;
  onChange: (personaId: InterviewerPersonaId) => void;
  name?: string;
}

export default function InterviewerPersonaSelector({
  value,
  onChange,
  name = 'interviewerPersona',
}: InterviewerPersonaSelectorProps) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold text-primary">Interviewer style</legend>
      <p className="text-xs text-muted">Choose a style for this session. Standard keeps the current neutral interviewer.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {INTERVIEWER_PERSONAS.map((persona) => (
          <label
            key={persona.id}
            className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2.5 transition-colors ${value === persona.id ? 'border-[var(--ca-accent-solid)] bg-[var(--ca-surface-muted)]' : 'border-[var(--ca-border)] hover:border-[var(--ca-border-strong)]'}`}
          >
            <input
              type="radio"
              name={name}
              value={persona.id}
              checked={value === persona.id}
              onChange={() => onChange(persona.id)}
              className="mt-0.5"
            />
            <span>
              <span className="block text-xs font-semibold text-primary">{persona.label}</span>
              <span className="block text-xs leading-relaxed text-muted">{persona.description}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
