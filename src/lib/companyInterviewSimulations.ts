export type CompanySimulation =
  | 'leadership_principles'
  | 'big_tech_loop'
  | 'startup_round'
  | 'campus_placement';

export const COMPANY_INTERVIEW_SIMULATIONS: Record<
  CompanySimulation,
  { label: string; category: string; description: string; focus: 'behavioral' | 'mixed'; recommended?: boolean }
> = {
  leadership_principles: {
    label: 'Leadership principles',
    category: 'Behavioral round',
    description: 'Explore ownership, customer impact, tough decisions, disagreement, and what you learned.',
    focus: 'behavioral',
  },
  big_tech_loop: {
    label: 'Big-tech loop',
    category: 'Full interview loop',
    description: 'Move through technical depth, systems thinking, collaboration, and behavioral questions.',
    focus: 'mixed',
    recommended: true,
  },
  startup_round: {
    label: 'Startup round',
    category: 'Founder-style conversation',
    description: 'Work through ambiguity, product impact, prioritization, and practical engineering tradeoffs.',
    focus: 'mixed',
  },
  campus_placement: {
    label: 'Campus placement',
    category: 'Early-career round',
    description: 'Practice introductions, projects, core CS concepts, problem solving, and communication.',
    focus: 'mixed',
  },
};

export function getCompanySimulationLabel(simulation?: CompanySimulation) {
  return simulation ? COMPANY_INTERVIEW_SIMULATIONS[simulation]?.label : undefined;
}
