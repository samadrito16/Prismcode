import React from 'react';
import { AlertCircle, Clock } from 'lucide-react';

interface AssessmentTimerProps {
  remainingSeconds: number;
  totalSeconds: number;
  sectionTitle?: string;
}

export default function AssessmentTimer({
  remainingSeconds,
  totalSeconds,
  sectionTitle,
}: AssessmentTimerProps) {
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;

  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const isLowTime = remainingSeconds <= 300; // Under 5 minutes
  const isCriticalTime = remainingSeconds <= 60; // Under 1 minute

  return (
    <div
      className={`flex items-center gap-2 rounded-lg px-3 py-1.5 font-mono text-xs font-medium border transition-colors tabular-nums ${
        isCriticalTime
          ? 'border-rose-500 bg-rose-500/15 text-rose-500'
          : isLowTime
          ? 'border-amber-500 bg-amber-500/15 text-amber-500'
          : 'text-primary'
      }`}
      style={
        isLowTime || isCriticalTime
          ? undefined
          : {
              borderColor: 'var(--ca-border)',
              backgroundColor: 'var(--ca-surface)',
            }
      }
      title={sectionTitle ? `Section Time Remaining (${sectionTitle})` : 'Time Remaining'}
    >
      <Clock size={14} strokeWidth={1.5} className={isCriticalTime ? 'text-rose-500' : isLowTime ? 'text-amber-500' : 'text-muted'} />
      <span>{formattedTime}</span>
      {isLowTime && <AlertCircle size={12} strokeWidth={1.5} className="shrink-0" />}
    </div>
  );
}
