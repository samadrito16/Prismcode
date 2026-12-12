import { useState } from 'react';
import { Check, Mic, Terminal } from 'lucide-react';
import { motion, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react';

const solution = [
  'let left = 0, right = a.length - 1;',
  'while (left < right) {',
  '  const sum = a[left] + a[right];',
  '  if (sum === target) {',
  '    return [a[left], a[right]];',
  '  }',
  '  if (sum < target) left++;',
  '  else right--;',
  '}',
  'return null;',
];

const checks = [
  { title: 'Find the target pair', result: '[2, 7]' },
  { title: 'Handle duplicate values', result: '[4, 4]' },
  { title: 'Handle a missing pair', result: 'null' },
];
const checkStops = [0, .57, .72, .87];
const voiceWave = [5, 10, 14, 8, 18, 12, 7, 16, 11, 6, 15, 9, 13, 5];

function useBeat(progress: MotionValue<number>, stops: readonly number[]) {
  const beat = useTransform(progress, (value) => (
    stops.reduce((active, stop, index) => value >= stop ? index : active, 0)
  ));
  const [current, setCurrent] = useState(() => beat.get());
  useMotionValueEvent(beat, 'change', setCurrent);
  return current;
}

function VoiceWave() {
  return (
    <span className="dash-voice-wave" aria-hidden="true">
      {voiceWave.map((height, index) => <span key={index} style={{ height }} />)}
    </span>
  );
}

export default function DashboardAiWorkspacePreview({
  progress,
}: {
  /** Supply scroll progress for the story. Omit it for a fixed, read-only dashboard sample. */
  progress?: MotionValue<number>;
}) {
  const sampleProgress = useMotionValue(.6);
  const activeProgress = progress ?? sampleProgress;
  const current = useBeat(activeProgress, checkStops);
  const highlight = useTransform(
    activeProgress,
    [0, .12, .24, .36, .48, .6, .72, .84, .96],
    ['0rem', '1.47rem', '2.94rem', '4.41rem', '5.88rem', '7.35rem', '8.82rem', '10.29rem', '13.23rem'],
  );

  return (
    <div className="dash-run" aria-hidden="true">
      <div className="dash-run-editor">
        <div className="dash-run-file"><Terminal size={15} /> two-sum.ts</div>
        <div className="dash-run-lines">
          <motion.div className="dash-run-highlight" style={{ top: highlight }} />
          <pre><code>{solution.map((line, index) => (
            <span key={index}><span className="dash-run-number">{index + 1}</span>{line}</span>
          ))}</code></pre>
        </div>
      </div>
      <div className="dash-run-output">
        <div className="dash-run-file">Sample tests <strong>{current}/3 passed</strong></div>
        <ol>
          {checks.map(({ title, result }, index) => (
            <li key={title} data-passed={index < current}>
              <span className="dash-run-check">{index < current ? <Check size={14} /> : <span />}</span>
              <span>{title}<code>{index < current ? result : 'Waiting'}</code></span>
            </li>
          ))}
        </ol>
        <div className="dash-run-coach">
          <span className="dash-run-coach-label"><Mic size={13} aria-hidden="true" /> Live AI Voice Coach <small>sample</small></span>
          <VoiceWave />
          <p>Your sum is below 9. What makes moving the left pointer safe?</p>
        </div>
      </div>
    </div>
  );
}
