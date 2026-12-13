import type { Item } from '@/api/items';
import { parsePeriod } from './period';

/**
 * The Wedding report's arithmetic. The checklist is every month goal in
 * Wedding, plus any week or day task that wasn't pulled from one (those would
 * count twice). Quarter and year goals are milestones over it.
 */

/** When an item should be done by: its own due date, or the end of its period. */
export function dueOf(item: Item): string {
    return item.due_date ?? parsePeriod(item.period_key)?.end ?? item.period_key;
}

export function checklist(items: Item[]): Item[] {
    return items
        .filter(
            (item) =>
                item.scope === 'month' ||
                ((item.scope === 'week' || item.scope === 'day') && item.parent_item_id === null),
        )
        .sort((a, b) => dueOf(a).localeCompare(dueOf(b)) || a.sort - b.sort || a.id - b.id);
}

const isDone = (item: Item) => item.status === 'done';

/** Open and past its date. Something due today isn't late until tomorrow. */
export const isLate = (item: Item, today: string) => !isDone(item) && dueOf(item) < today;

export type Pace = {
    total: number;
    done: number;
    /** How many should be done by now: those whose date has passed. */
    expected: number;
    late: number;
    /** Done beyond what was due, when ahead. */
    ahead: number;
    state: 'complete' | 'behind' | 'ahead' | 'on-track';
};

export function pace(tasks: Item[], today: string): Pace {
    const total = tasks.length;
    const done = tasks.filter(isDone).length;
    const expected = tasks.filter((task) => dueOf(task) < today).length;
    const late = tasks.filter((task) => isLate(task, today)).length;
    const ahead = Math.max(0, done - expected);
    const state =
        total > 0 && done === total
            ? 'complete'
            : late > 0
              ? 'behind'
              : ahead > 0
                ? 'ahead'
                : 'on-track';

    return { total, done, expected, late, ahead, state };
}

export type MonthColumn = {
    key: string;
    tasks: Item[];
    done: number;
    late: number;
    isCurrent: boolean;
    isPast: boolean;
};

/** One column per month, from the first task's month to the last's, gaps included. */
export function months(tasks: Item[], today: string): MonthColumn[] {
    if (tasks.length === 0) {
        return [];
    }

    const monthOf = (task: Item) => dueOf(task).slice(0, 7);
    const keys = tasks.map(monthOf).sort();
    const thisMonth = today.slice(0, 7);
    const columns: MonthColumn[] = [];

    for (let key = keys[0]; key <= keys.at(-1)!; key = nextMonth(key)) {
        const inMonth = tasks.filter((task) => monthOf(task) === key);

        columns.push({
            key,
            tasks: inMonth,
            done: inMonth.filter(isDone).length,
            late: inMonth.filter((task) => isLate(task, today)).length,
            isCurrent: key === thisMonth,
            isPast: key < thisMonth,
        });
    }

    return columns;
}

function nextMonth(key: string): string {
    const [year, month] = key.split('-').map(Number);

    return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
}

export type Milestone = { goal: Item; total: number; done: number };

/** Quarter and year goals, each with the checklist items under it. */
export function milestones(items: Item[], tasks: Item[]): Milestone[] {
    const quarters = items.filter((item) => item.scope === 'quarter');
    const years = items.filter((item) => item.scope === 'year');
    const under = (goal: Item, pool: Item[]) =>
        pool.filter((one) => one.parent_item_id === goal.id);

    const forQuarter = (goal: Item) => {
        const children = under(goal, tasks);

        return { goal, total: children.length, done: children.filter(isDone).length };
    };
    const forYear = (goal: Item) => {
        // A year counts everything under its quarters, and anything placed straight under it.
        const children = [
            ...under(goal, tasks),
            ...under(goal, quarters).flatMap((quarter) => under(quarter, tasks)),
        ];

        return { goal, total: children.length, done: children.filter(isDone).length };
    };

    return [...quarters.map(forQuarter), ...years.map(forYear)].sort(
        (a, b) =>
            endOf(a.goal).localeCompare(endOf(b.goal)) ||
            // A year sorts after its own quarters.
            (a.goal.scope === 'year' ? 1 : 0) - (b.goal.scope === 'year' ? 1 : 0),
    );
}

const endOf = (item: Item) => parsePeriod(item.period_key)?.end ?? item.period_key;

/** Whole days from today to the date; negative once it has passed. */
export function daysUntil(date: string, today: string): number {
    const at = (ymd: string) => {
        const [year, month, day] = ymd.split('-').map(Number);

        return Date.UTC(year, month - 1, day);
    };

    return Math.round((at(date) - at(today)) / 86_400_000);
}

/** A line of encouragement that fits where things stand. */
export function cheer(state: Pace, daysLeft: number | null): string {
    if (state.total === 0) {
        return 'Add the first task and this fills in.';
    }

    if (state.state === 'complete') {
        return daysLeft !== null && daysLeft > 0
            ? 'Every box is checked. All that’s left is the party.'
            : 'Every box is checked. Congratulations!';
    }

    if (state.state === 'behind') {
        return state.late === 1
            ? 'One thing slipped past its date. Knock it out and you’re right back on pace.'
            : `${state.late} things slipped past their dates. Start with the oldest; each one gets you closer.`;
    }

    if (state.state === 'ahead') {
        return `${state.ahead} ahead of schedule. Future you says thanks.`;
    }

    return state.done === 0
        ? 'Right on schedule. The first checkmark is the best one.'
        : 'Right on schedule. Keep the streak going.';
}
