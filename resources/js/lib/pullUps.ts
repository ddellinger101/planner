import { MAX_PULL_UPS, type PullUpEntry } from '@/api/pullUps';

/** The best set so far; the first time it was reached, if more than once. */
export const bestSet = (entries: PullUpEntry[]): PullUpEntry | undefined =>
    entries.reduce<PullUpEntry | undefined>(
        (best, entry) => (best && best.reps >= entry.reps ? best : entry),
        undefined,
    );

/** What was typed as a whole number of pull-ups, or null if it isn't one. Zero counts. */
export function parsePullUps(text: string, least = 0): number | null {
    const value = Number(text);

    return text.trim() !== '' && Number.isInteger(value) && value >= least && value <= MAX_PULL_UPS
        ? value
        : null;
}
