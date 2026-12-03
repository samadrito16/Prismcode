import {
  ArrowRight,
  BarChart2,
  Code2,
  Compass,
  Flame,
  GraduationCap,
  Layers,
  Terminal,
  Trophy,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { platformRoadmapCards, type RoadmapCardData } from '../data/platformRoadmap';
import DashboardHero from '../components/DashboardHero';
import { StudyCoachButton } from '../components/ai/StudyCoachButton';
import { useApp } from '../context/AppContext';
import SlidingTopicsTicker from '../components/SlidingTopicsTicker';
import {
  DailyChallengeCard,
  ContinueWhereYouLeftOff,
} from '../components/OverviewSections';

export default function Dashboard() {
  const { solvedIds, activityLog } = useApp();

  return (
    <div className="space-y-12 dashboard-page pb-16">
      <DashboardHero />

      <div className="flex justify-end">
        <StudyCoachButton
          title="dashboard"
          question="Help me pick a short coding practice session for today."
          summary={{ solvedCount: solvedIds.length, recentActivityCount: activityLog.slice(0, 10).length }}
        />
      </div>

      <SlidingTopicsTicker />

      <div className="space-y-8">
        <DailyChallengeCard />
        <ContinueWhereYouLeftOff />
      </div>

      <section className="space-y-6 pt-4">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-primary">
            Explore practice
          </h2>
          <p className="mt-2 text-sm text-secondary leading-6">
            Structured problem sets, pattern drills, multi-file debugging reviews, and timed company assessments in one workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {platformRoadmapCards.map((card, index) => (
            <RoadmapCard key={card.id} card={card} index={index} />
          ))}
        </div>
      </section>
    </div>
  );
}

function RoadmapCard({ card, index }: { card: RoadmapCardData; index: number }) {
  const summaries: Record<string, string> = {
    'placement-simulator': 'Practice timed company assessments and review your results.',
    'problem-arena': 'Solve coding problems across topics and difficulty levels.',
    'pattern-mastery': 'Learn common problem-solving patterns through guided drills.',
    'ai-code-review': 'Review and debug multi-file code challenges.',
    'learning-paths': 'Follow guided paths from fundamentals to interview practice.',
    'cloud-ide': 'Write and run code in the browser workspace.',
    'daily-challenges': 'Build a practice habit with a new daily challenge.',
    'competitive-benchmarks': 'Compare your progress on the leaderboard.',
    'progress-analytics': 'See your activity and track your progress over time.',
  };
  return (
    <article
      className="flex flex-col justify-between rounded-xl border p-5 transition-colors hover:border-[var(--ca-text-muted)]"
      style={{
        backgroundColor: 'var(--ca-surface)',
        borderColor: 'var(--ca-border)',
      }}
    >
      <div>
        <div className="flex items-center justify-between gap-3 mb-4">
          <span
            className="inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-xs font-medium text-secondary border"
            style={{ backgroundColor: 'var(--ca-surface-muted)', borderColor: 'var(--ca-border)' }}
          >
            {getCardIcon(card.id)}
            <span>{card.badge}</span>
          </span>

          <span className="font-mono text-xs text-muted tabular-nums">
            {String(index + 1).padStart(2, '0')}
          </span>
        </div>

        <h3 className="font-display text-lg font-medium tracking-tight text-primary">
          {card.title}
        </h3>
        <p className="mt-2 text-sm leading-6 text-secondary">
          {summaries[card.id] ?? card.description}
        </p>
      </div>

      <div className="mt-6 pt-4 border-t flex items-center justify-end" style={{ borderColor: 'var(--ca-border)' }}>
        <Link
          to={card.link}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
        >
          {card.linkText} <ArrowRight size={14} strokeWidth={1.5} />
        </Link>
      </div>
    </article>
  );
}

function getCardIcon(id: string) {
  switch (id) {
    case 'placement-simulator':
      return <GraduationCap size={16} strokeWidth={1.5} className="text-muted" />;
    case 'problem-arena':
      return <Code2 size={16} strokeWidth={1.5} className="text-muted" />;
    case 'pattern-mastery':
      return <Layers size={16} strokeWidth={1.5} className="text-muted" />;
    case 'learning-paths':
      return <Compass size={16} strokeWidth={1.5} className="text-muted" />;
    case 'cloud-ide':
      return <Terminal size={16} strokeWidth={1.5} className="text-muted" />;
    case 'daily-challenges':
      return <Flame size={16} strokeWidth={1.5} className="text-muted" />;
    case 'competitive-benchmarks':
      return <Trophy size={16} strokeWidth={1.5} className="text-muted" />;
    case 'progress-analytics':
      return <BarChart2 size={16} strokeWidth={1.5} className="text-muted" />;
    default:
      return <Layers size={16} strokeWidth={1.5} className="text-muted" />;
  }
}

export function DifficultyBadge({ difficulty }: { difficulty: string }) {
  const cls =
    difficulty === 'Easy'
      ? 'difficulty-easy'
      : difficulty === 'Medium'
      ? 'difficulty-medium'
      : 'difficulty-hard';
  return <span className={`difficulty-badge ${cls}`}>{difficulty}</span>;
}
