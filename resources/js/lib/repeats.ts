import type { Scope } from './period';

/** How often a goal comes round within its period. */
export type RepeatsEvery = 'quarter' | 'month' | 'week';

/** What a goal of each length can repeat every; the twin of GoalRepeater::CHOICES. */
const CHOICES: Record<Scope, RepeatsEvery[]> = {
    year: ['quarter', 'month'],
    quarter: ['month', 'week'],
    month: ['week'],
    week: [],
    day: [],
};

export const repeatChoices = (scope: Scope) => CHOICES[scope];

/** "Every month" */
export const repeatName = (every: RepeatsEvery) => `Every ${every}`;
