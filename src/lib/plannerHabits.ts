import { readStorage, writeStorageSafe } from './storage';

export interface Habit {
  id: string;
  name: string;
  targetMinutes?: number;
  color?: string;
  streakDays?: number;
  createdAt: string;
}

const key = 'prismcode-year-habits';
const changeEvent = 'prismcode:planner-habits';

export function readPlannerHabits(): Habit[] {
  const habits = readStorage<Habit[]>(key, []);
  return Array.isArray(habits) ? habits.filter(h => h && !(h.id === 'habit-1' && h.name === 'Labs & Practice')) : [];
}

export function subscribePlannerHabits(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === key || event.key === 'codearena-year-habits') listener();
  };
  window.addEventListener(changeEvent, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(changeEvent, listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function updatePlannerHabits(update: (habits: Habit[]) => Habit[]) {
  const result = writeStorageSafe(key, update(readPlannerHabits()));
  if (result.ok) window.dispatchEvent(new Event(changeEvent));
  return result;
}

export function createPlannerHabit(name: string, targetMinutes = 20, color = '#10b981') {
  const habit: Habit = { id: crypto.randomUUID(), name: name.trim(), targetMinutes, color,
    streakDays: 0, createdAt: new Date().toISOString() };
  return updatePlannerHabits(current => [...current, habit]);
}
