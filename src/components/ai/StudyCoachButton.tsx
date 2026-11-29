import { Sparkles } from 'lucide-react';
import { useAi } from '../../context/AiContext';

export function StudyCoachButton({ title, question, summary }: { title: string; question: string; summary: Record<string, unknown> }) {
  const { openDrawer, drawerAvailable } = useAi();
  if (!drawerAvailable) return null;
  return <button type="button" className="btn-secondary text-xs" onClick={() => openDrawer({
    mode: 'concept', question, study: { title, summary: JSON.stringify(summary) },
  })}><Sparkles size={14} /> Ask AI Study Coach</button>;
}
