import type { InterviewSpeaker } from '../../lib/mockInterviewApi';
import { splitSpeakerContributions } from '../../lib/mockInterviewFormats';

export function SpeakerContributions({ text, speakers }: { text: string; speakers: InterviewSpeaker[] }) {
  return (
    <div className="space-y-2">
      {splitSpeakerContributions(text, speakers).map(({ speaker, text: contribution }, index) => (
        <div key={index}>
          {speaker && <div className="text-xs font-semibold text-primary">{speaker.name} · {speaker.role}</div>}
          {contribution && <p className="whitespace-pre-wrap break-words">{contribution}</p>}
        </div>
      ))}
    </div>
  );
}
