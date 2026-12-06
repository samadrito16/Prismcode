export type SqlMilestone = { files: string[]; seedSql: string; query: string; expected: Record<string, unknown>[]; rejects?: string[] };
export type ProjectMilestone = {
  id: string; order: number; title: string; briefMarkdown: string; starterPatch: Record<string, string>;
  reviewChecklist: string[]; testIds: string[]; testScript: string; entryFiles?: string[]; sql?: SqlMilestone;
};
export type GuidedProject = { id: string; title: string; stack: string; description: string; milestones: ProjectMilestone[] };
export type Check = { testId: string; passed: boolean; error?: string };
export type ProjectReview = { milestoneId: string; passed: boolean; summary: string; findings: string[] };
export type Progress = { projectId: string; unlockedMilestone: number; completedMilestones: string[];
  filesSnapshot: Record<string, string>; reviewReports: ProjectReview[] };
export function starterThrough(project: GuidedProject, order: number): Record<string, string> {
  return Object.assign({}, ...project.milestones.slice(0, order + 1).map(milestone => milestone.starterPatch));
}
export function withStarters(project: GuidedProject, order: number, files: Record<string, string>) {
  return { ...starterThrough(project, order), ...files };
}

export const testEntry = '__project_tests__.ts';
export function filesForChecks(milestone: ProjectMilestone, files: Record<string, string>) {
  return { ...files, [testEntry]: (milestone.entryFiles ?? []).map(name => 'export * from ' + JSON.stringify('./' + name) + ';').join('\n') };
}
