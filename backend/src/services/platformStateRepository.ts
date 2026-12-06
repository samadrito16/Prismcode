import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Prisma, type AdaptiveSkillState as DbAdaptiveState, type InteractiveInterviewSession as DbInterviewSession,
  type PrismaClient } from '@prisma/client';
import { config } from '../config.js';
import { contentDatabase } from '../db/prisma.js';

type JsonObject = Prisma.JsonObject;
export type InterviewKind = 'coding_interactive' | 'system_design';
type InterviewStatus = 'active' | 'completed';

interface AdaptiveData {
  skillRadar: Record<string, { score: number; attempts: number; lastPracticedAt: string | null }>;
  queueItems: JsonObject[];
  spacedItems: JsonObject[];
}

export interface AdaptiveSkillState extends AdaptiveData {
  userId: string;
  updatedAt: string;
}

interface ProjectData {
  unlockedMilestone: number;
  completedMilestones: string[];
  filesSnapshot: Record<string, string>;
  reviewReports: JsonObject[];
}

export interface ProjectProgress extends ProjectData {
  userId: string;
  projectId: string;
  updatedAt: string;
}

export type ProjectProgressSummary = Omit<ProjectProgress, 'filesSnapshot' | 'reviewReports'>;
export type InterviewSessionSummary = Omit<InteractiveInterviewSession, 'transcript' | 'canvasState' | 'rubricReport' | 'codingWork'>;

interface InterviewStart {
  kind: InterviewKind;
  presetId: string;
  problemId?: string;
}

export interface InteractiveInterviewSession {
  id: string;
  userId: string;
  kind: InterviewKind;
  presetId: string;
  status: InterviewStatus;
  problemId: string | null;
  transcript: {
    role: 'learner' | 'interviewer';
    text: string;
    timestamp: string;
    work?: JsonObject;
    phase: 'clarify' | 'approach' | 'coding_or_design' | 'follow_up';
  }[];
  canvasState: JsonObject | null;
  codingWork: JsonObject | null;
  rubricReport: JsonObject | null;
  startedAt: string;
  completedAt: string | null;
}

type InterviewUpdate = Partial<Pick<InteractiveInterviewSession, 'transcript' | 'canvasState' | 'rubricReport' | 'codingWork'>>
  & { complete?: boolean; previousTranscript?: InteractiveInterviewSession['transcript'] };

export interface PlatformStateRepository {
  getAdaptiveState(userId: string): Promise<AdaptiveSkillState | null>;
  saveAdaptiveState(userId: string, patch: Partial<AdaptiveData>): Promise<AdaptiveSkillState>;
  mergeAdaptiveQueueItems(userId: string, items: (JsonObject & { id: string })[]): Promise<void>;
  deleteAdaptiveState(userId: string): Promise<boolean>;
  listProjectProgress(userId: string): Promise<ProjectProgressSummary[]>;
  getProjectProgress(userId: string, projectId: string): Promise<ProjectProgress | null>;
  saveProjectProgress(userId: string, projectId: string, patch: Partial<ProjectData>): Promise<ProjectProgress>;
  commitProjectReview(userId: string, projectId: string, order: number, data: ProjectData): Promise<ProjectProgress | null>;
  deleteProjectProgress(userId: string, projectId: string): Promise<boolean>;
  createInterviewSession(userId: string, input: InterviewStart): Promise<InteractiveInterviewSession>;
  listInterviewSessions(userId: string): Promise<InterviewSessionSummary[]>;
  getInterviewSession(userId: string, id: string): Promise<InteractiveInterviewSession | null>;
  updateInterviewSession(userId: string, id: string, update: InterviewUpdate): Promise<InteractiveInterviewSession | null>;
  deleteInterviewSession(userId: string, id: string): Promise<boolean>;
}

const emptyAdaptive = (): AdaptiveData => ({ skillRadar: {}, queueItems: [], spacedItems: [] });
const emptyProject = (): ProjectData => ({
  unlockedMilestone: 0, completedMilestones: [], filesSnapshot: {}, reviewReports: [],
});
function mergeQueue(queue: JsonObject[], items: (JsonObject & { id: string })[]) {
  const keys = new Set(queue.map(item => item.id));
  return [...queue, ...items.filter(item => !keys.has(item.id))];
}
const interviewListLimit = 50;
const timestamp = () => new Date().toISOString();
const byKey = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0;

interface JsonStore {
  adaptive: AdaptiveSkillState[];
  projects: ProjectProgress[];
  interviews: InteractiveInterviewSession[];
}

function replaceRow<Row, Patch extends Partial<Row>>(
  rows: Row[], match: (row: Row) => boolean, defaults: Row, patch: Patch,
): Row {
  const index = rows.findIndex(match);
  const row = { ...(rows[index] ?? defaults), ...patch };
  if (index < 0) rows.push(row);
  else rows[index] = row;
  return row;
}

function deleteRow<Row>(rows: Row[], match: (row: Row) => boolean) {
  const index = rows.findIndex(match);
  if (index < 0) return false;
  rows.splice(index, 1);
  return true;
}

/** Local single-server fallback. Atomic replacement keeps readers on a complete snapshot. */
export class JsonPlatformStateRepository implements PlatformStateRepository {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly file = path.join(path.dirname(config.dbPath), 'platform_state.json')) {}

  private async read(): Promise<JsonStore> {
    try {
      const state: JsonStore = JSON.parse(await readFile(this.file, 'utf8'));
      if (!Array.isArray(state?.adaptive) || !Array.isArray(state.projects) || !Array.isArray(state.interviews)) {
        throw new Error('Invalid platform state file.');
      }
      return state;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      return { adaptive: [], projects: [], interviews: [] };
    }
  }

  private mutate<T>(change: (state: JsonStore) => T): Promise<T> {
    const operation = this.queue.then(async () => {
      const state = await this.read();
      const result = change(state);
      if (result === null || result === false) return result;
      const temp = `${this.file}.${randomUUID()}.tmp`;
      await mkdir(path.dirname(this.file), { recursive: true });
      try {
        await writeFile(temp, JSON.stringify(state), { encoding: 'utf8', mode: 0o600, flag: 'wx' });
        await rename(temp, this.file);
      } finally {
        await rm(temp, { force: true }).catch(() => undefined);
      }
      return result;
    });
    this.queue = operation.catch(() => undefined);
    return operation;
  }

  async getAdaptiveState(userId: string) {
    return (await this.read()).adaptive.find(row => row.userId === userId) ?? null;
  }

  saveAdaptiveState(userId: string, patch: Partial<AdaptiveData>) {
    return this.mutate(state => replaceRow(state.adaptive, row => row.userId === userId,
      { userId, ...emptyAdaptive(), updatedAt: '' }, { ...patch, updatedAt: timestamp() }));
  }

  async mergeAdaptiveQueueItems(userId: string, items: (JsonObject & { id: string })[]) {
    await this.mutate(state => {
      const previous = state.adaptive.find(row => row.userId === userId);
      const queueItems = mergeQueue(previous?.queueItems ?? [], items);
      return replaceRow(state.adaptive, row => row.userId === userId,
        { userId, ...emptyAdaptive(), updatedAt: '' }, { queueItems, updatedAt: timestamp() });
    });
  }

  deleteAdaptiveState(userId: string) {
    return this.mutate(state => deleteRow(state.adaptive, row => row.userId === userId));
  }

  async listProjectProgress(userId: string) {
    return (await this.read()).projects.filter(row => row.userId === userId).sort((a, b) => byKey(a.projectId, b.projectId))
      .map(({ filesSnapshot, reviewReports, ...summary }) => summary);
  }

  async getProjectProgress(userId: string, projectId: string) {
    return (await this.read()).projects.find(row => row.userId === userId && row.projectId === projectId) ?? null;
  }

  saveProjectProgress(userId: string, projectId: string, patch: Partial<ProjectData>) {
    return this.mutate(state => replaceRow(state.projects, row => row.userId === userId && row.projectId === projectId,
      { userId, projectId, ...emptyProject(), updatedAt: '' }, { ...patch, updatedAt: timestamp() }));
  }

  commitProjectReview(userId: string, projectId: string, order: number, data: ProjectData) {
    return this.mutate(state => {
      const match = (row: ProjectProgress) => row.userId === userId && row.projectId === projectId;
      const existing = state.projects.find(match);
      if ((existing?.unlockedMilestone ?? 0) !== order) return null;
      return replaceRow(state.projects, match, { userId, projectId, ...emptyProject(), updatedAt: '' },
        { ...data, updatedAt: timestamp() });
    });
  }

  deleteProjectProgress(userId: string, projectId: string) {
    return this.mutate(state => deleteRow(state.projects, row => row.userId === userId && row.projectId === projectId));
  }

  createInterviewSession(userId: string, input: InterviewStart) {
    return this.mutate(state => {
      const session: InteractiveInterviewSession = {
        ...input, id: randomUUID(), userId, status: 'active', problemId: input.problemId ?? null,
        transcript: [], canvasState: null, codingWork: null, rubricReport: null, startedAt: timestamp(), completedAt: null,
      };
      state.interviews.push(session);
      return session;
    });
  }

  async listInterviewSessions(userId: string) {
    return (await this.read()).interviews.filter(row => row.userId === userId)
      .sort((a, b) => byKey(b.startedAt, a.startedAt) || byKey(b.id, a.id)).slice(0, interviewListLimit)
      .map(({ transcript, canvasState, codingWork, rubricReport, ...summary }) => summary);
  }

  async getInterviewSession(userId: string, id: string) {
    const row = (await this.read()).interviews.find(row => row.userId === userId && row.id === id);
    return row ? { ...row, codingWork: row.codingWork ?? null } : null;
  }

  updateInterviewSession(userId: string, id: string, { complete, previousTranscript, ...patch }: InterviewUpdate) {
    return this.mutate(state => {
      const session = state.interviews.find(row => row.userId === userId && row.id === id && row.status === 'active');
      if (!session || previousTranscript && JSON.stringify(session.transcript) !== JSON.stringify(previousTranscript)) return null;
      Object.assign(session, patch);
      session.codingWork ??= null;
      if (complete) {
        session.status = 'completed';
        session.completedAt = timestamp();
      }
      return session;
    });
  }

  deleteInterviewSession(userId: string, id: string) {
    return this.mutate(state => deleteRow(state.interviews, row => row.userId === userId && row.id === id));
  }
}

function serializeUpdated<Row extends { updatedAt: Date }>({ updatedAt, ...row }: Row) {
  return { ...row, updatedAt: updatedAt.toISOString() };
}

function serializeAdaptive(row: DbAdaptiveState): AdaptiveSkillState {
  return {
    ...serializeUpdated(row), skillRadar: row.skillRadar as AdaptiveData['skillRadar'],
    queueItems: row.queueItems as JsonObject[], spacedItems: row.spacedItems as JsonObject[],
  };
}

function serializeInterview<Row extends { kind: string; status: string; startedAt: Date; completedAt: Date | null }>(
  { kind, status, startedAt, completedAt, ...row }: Row,
) {
  return { ...row, kind: kind as InterviewKind, status: status as InterviewStatus,
    startedAt: startedAt.toISOString(), completedAt: completedAt?.toISOString() ?? null };
}

function serializeFullInterview(row: DbInterviewSession): InteractiveInterviewSession {
  return {
    ...serializeInterview(row), transcript: row.transcript as InteractiveInterviewSession['transcript'],
    canvasState: row.canvasState as JsonObject | null, codingWork: row.codingWork as JsonObject | null, rubricReport: row.rubricReport as JsonObject | null,
  };
}

function jsonOrNull(value: JsonObject | null | undefined) {
  return value === null ? Prisma.DbNull : value;
}

export class PostgresPlatformStateRepository implements PlatformStateRepository {
  constructor(private readonly db: PrismaClient) {}

  async getAdaptiveState(userId: string) {
    const row = await this.db.adaptiveSkillState.findUnique({ where: { userId } });
    return row ? serializeAdaptive(row) : null;
  }

  async saveAdaptiveState(userId: string, patch: Partial<AdaptiveData>) {
    const row = await this.db.adaptiveSkillState.upsert({
      where: { userId }, create: { ...emptyAdaptive(), ...patch, userId }, update: { ...patch, updatedAt: new Date() },
    });
    return serializeAdaptive(row);
  }

  async mergeAdaptiveQueueItems(userId: string, items: (JsonObject & { id: string })[]) {
    await this.db.$transaction(async tx => {
      await tx.adaptiveSkillState.createMany({ data: { userId, ...emptyAdaptive() }, skipDuplicates: true });
      const [locked] = await tx.$queryRaw<{ queue_items: JsonObject[] }[]>
        `SELECT queue_items FROM adaptive_skill_state WHERE user_id = ${userId} FOR UPDATE`;
      await tx.adaptiveSkillState.update({ where: { userId }, data: { queueItems: mergeQueue(locked.queue_items, items) } });
    });
  }

  async deleteAdaptiveState(userId: string) {
    return (await this.db.adaptiveSkillState.deleteMany({ where: { userId } })).count > 0;
  }

  async listProjectProgress(userId: string) {
    const rows = await this.db.projectProgress.findMany({
      where: { userId },
      select: { projectId: true, userId: true, unlockedMilestone: true, completedMilestones: true, updatedAt: true },
    });
    return rows.map(row => serializeUpdated(row) as ProjectProgressSummary).sort((a, b) => byKey(a.projectId, b.projectId));
  }

  async getProjectProgress(userId: string, projectId: string) {
    const row = await this.db.projectProgress.findUnique({ where: { userId_projectId: { userId, projectId } } });
    return row ? serializeUpdated(row) as ProjectProgress : null;
  }

  async saveProjectProgress(userId: string, projectId: string, patch: Partial<ProjectData>) {
    const row = await this.db.projectProgress.upsert({
      where: { userId_projectId: { userId, projectId } },
      create: { ...emptyProject(), ...patch, userId, projectId }, update: { ...patch, updatedAt: new Date() },
    });
    return serializeUpdated(row) as ProjectProgress;
  }

  async commitProjectReview(userId: string, projectId: string, order: number, data: ProjectData) {
    return this.db.$transaction(async tx => {
      await tx.projectProgress.createMany({ data: { userId, projectId, ...emptyProject() }, skipDuplicates: true });
      const [row] = await tx.projectProgress.updateManyAndReturn({ where: { userId, projectId, unlockedMilestone: order }, data });
      return row ? serializeUpdated(row) as ProjectProgress : null;
    });
  }

  async deleteProjectProgress(userId: string, projectId: string) {
    return (await this.db.projectProgress.deleteMany({ where: { userId, projectId } })).count > 0;
  }

  async createInterviewSession(userId: string, input: InterviewStart) {
    const row = await this.db.interactiveInterviewSession.create({
      data: { ...input, id: randomUUID(), userId, status: 'active', transcript: [] },
    });
    return serializeFullInterview(row);
  }

  async listInterviewSessions(userId: string) {
    const rows = await this.db.interactiveInterviewSession.findMany({
      where: { userId }, orderBy: [{ startedAt: 'desc' }, { id: 'desc' }], take: interviewListLimit,
      select: { id: true, userId: true, kind: true, presetId: true, status: true, problemId: true, startedAt: true, completedAt: true },
    });
    return rows.map(serializeInterview);
  }

  async getInterviewSession(userId: string, id: string) {
    const row = await this.db.interactiveInterviewSession.findFirst({ where: { id, userId } });
    return row ? serializeFullInterview(row) : null;
  }

  async updateInterviewSession(userId: string, id: string, update: InterviewUpdate) {
    const [row] = await this.db.interactiveInterviewSession.updateManyAndReturn({
      where: { id, userId, status: 'active',
        ...(update.previousTranscript && { transcript: { equals: update.previousTranscript } }) },
      data: {
        transcript: update.transcript,
        canvasState: jsonOrNull(update.canvasState),
        codingWork: jsonOrNull(update.codingWork),
        rubricReport: jsonOrNull(update.rubricReport),
        ...(update.complete ? { status: 'completed', completedAt: new Date() } : { status: 'active' }),
      },
    });
    return row ? serializeFullInterview(row) : null;
  }

  async deleteInterviewSession(userId: string, id: string) {
    return (await this.db.interactiveInterviewSession.deleteMany({ where: { id, userId } })).count > 0;
  }
}

let repository: PlatformStateRepository | undefined;

export function getPlatformStateRepository(): PlatformStateRepository {
  const postgres = contentDatabase();
  return repository ??= postgres ? new PostgresPlatformStateRepository(postgres) : new JsonPlatformStateRepository();
}
