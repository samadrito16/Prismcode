import { readStorage, writeStorageSafe } from './storage';

export type PlanCategory = 'work' | 'learning' | 'health' | 'travel' | 'personal';

export interface YearPlan {
  id: string;
  title: string;
  dateKey: string;
  category: PlanCategory;
  createdAt: string;
  durationMinutes?: number;
}

const key = 'prismcode-year-plans';
const changed = 'prismcode:planner-entries';

export function readPlannerEntries(): YearPlan[] {
  const entries = readStorage<YearPlan[]>(key, []);
  return Array.isArray(entries) ? entries : [];
}

export function subscribePlannerEntries(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === key || event.key === 'codearena-year-plans') listener();
  };
  window.addEventListener(changed, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(changed, listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function updatePlannerEntries(update: (entries: YearPlan[]) => YearPlan[]) {
  const result = writeStorageSafe(key, update(readPlannerEntries()));
  if (result.ok) window.dispatchEvent(new Event(changed));
  return result;
}

export function createPlannerEntry(entry: Omit<YearPlan, 'id' | 'createdAt'>) {
  return updatePlannerEntries(entries => [{ ...entry, id: crypto.randomUUID(), createdAt: new Date().toISOString() }, ...entries]);
}
