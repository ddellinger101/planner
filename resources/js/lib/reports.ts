import type { PullUpEntry } from '@/api/pullUps';
import type { ReportWorkout, RoutineReport } from '@/api/reports';
import type { WeightEntry } from '@/api/weight';
import { nextPeriod, periodFromDate, type Period } from '@/lib/period';

// The arithmetic behind the Reports page: from the raw record to the points a
// graph draws. Nothing here touches the screen or the server.

/** How a graph's points are spaced: one per day (or workout), week or month. */
export type Grain = 'day' | 'week' | 'month';

export type Point = {
    key: string;
    /** What the tooltip and the table call it. */
    label: string;
    /** What the axis calls it. */
    tick: string;
    /** Null where there is nothing to say, which is not the same as zero. */
    value: number | null;
};

const DAY = 86_400_000;

export const addDays = (ymd: string, days: number) =>
    new Date(Date.parse(`${ymd}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

export const formatDay = (ymd: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(
        new Date(`${ymd}T00:00:00Z`),
    );

export const mondayOf = (ymd: string) => periodFromDate('week', ymd).start;

/** 0 for Monday to 6 for Sunday. */
export const weekdayOf = (ymd: string) => (new Date(`${ymd}T00:00:00Z`).getUTCDay() + 6) % 7;

export const WEEKDAYS = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
];

export function daysBetween(from: string, to: string): string[] {
    const days: string[] = [];

    for (let day = from; day <= to; day = addDays(day, 1)) {
        days.push(day);
    }

    return days;
}

// Ranges -----------------------------------------------------------------------

export const RANGES = [
    { key: '1M', days: 30, label: 'Last month' },
    { key: '3M', days: 91, label: 'Last 3 months' },
    { key: '6M', days: 182, label: 'Last 6 months' },
    { key: '1Y', days: 365, label: 'Last year' },
    { key: 'YTD', days: 'year', label: 'This year' },
    { key: 'All', days: null, label: 'All time' },
] as const;

export type RangeKey = (typeof RANGES)[number]['key'];

/** The first day of a range ending today; null for all time. */
export function rangeStart(key: RangeKey, today: string): string | null {
    const { days } = RANGES.find((range) => range.key === key)!;

    if (days === null) {
        return null;
    }

    return days === 'year' ? `${today.slice(0, 4)}-01-01` : addDays(today, -days);
}

// Grouping ---------------------------------------------------------------------

type Bucket = { key: string; label: string; tick: string; start: string; end: string };

function dayBucket(day: string): Bucket {
    return {
        key: day,
        label: formatDay(day, {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        }),
        tick: formatDay(day, { month: 'short', day: 'numeric' }),
        start: day,
        end: day,
    };
}

function periodBucket(period: Period, grain: 'week' | 'month'): Bucket {
    return {
        key: period.key,
        label:
            grain === 'week'
                ? `Week of ${formatDay(period.start, { month: 'short', day: 'numeric', year: 'numeric' })}`
                : formatDay(period.start, { month: 'long', year: 'numeric' }),
        tick: formatDay(
            period.start,
            grain === 'week'
                ? { month: 'short', day: 'numeric' }
                : { month: 'short', year: '2-digit' },
        ),
        start: period.start,
        end: period.end,
    };
}

export function buckets(from: string, to: string, grain: Grain): Bucket[] {
    if (grain === 'day') {
        return daysBetween(from, to).map(dayBucket);
    }

    const list: Bucket[] = [];

    for (
        let period = periodFromDate(grain, from);
        period.start <= to;
        period = nextPeriod(period)
    ) {
        list.push(periodBucket(period, grain));
    }

    return list;
}

/** Share rows out to their buckets in one pass, whatever order they come in. */
function grouped<T extends { date: string }>(
    rows: T[],
    from: string,
    to: string,
    grain: Grain,
): [Bucket, T[]][] {
    const keyOf = (date: string) => (grain === 'day' ? date : periodFromDate(grain, date).key);
    const byKey = new Map<string, T[]>();

    for (const row of rows) {
        const key = keyOf(row.date);
        byKey.set(key, [...(byKey.get(key) ?? []), row]);
    }

    return buckets(from, to, grain).map((bucket) => [bucket, byKey.get(bucket.key) ?? []]);
}

const toPoint = ({ key, label, tick }: Bucket, value: number | null): Point => ({
    key,
    label,
    tick,
    value,
});

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

// Routines ---------------------------------------------------------------------

/** What a routine graph is about: everything, one routine, or one habit. */
export type RoutineScope = 'all' | 'morning' | 'evening' | 'anytime' | number;

/** The circles a day had to check off, and which of them were. */
export type DayRecord = {
    date: string;
    due: number;
    done: number;
    habits: { id: number; target: number; done: boolean }[];
};

/** A full day: every circle checked, however many times a week each is meant. */
export const isFull = (day: DayRecord) => day.due > 0 && day.done === day.due;

/** The first day there is anything to report. */
export const routinesStart = (report: RoutineReport, today: string): string =>
    report.habits.reduce(
        (first, habit) => (habit.active_from < first ? habit.active_from : first),
        today,
    );

export function routineDays(
    report: RoutineReport,
    from: string,
    to: string,
    scope: RoutineScope,
): DayRecord[] {
    const chosen = report.habits
        .filter((habit) =>
            typeof scope === 'number'
                ? habit.id === scope
                : scope === 'all' || habit.routine === scope,
        )
        .map((habit) => ({ ...habit, done: new Set(habit.done) }));

    return daysBetween(from, to).map((date) => {
        const habits = chosen
            .filter(
                (habit) =>
                    habit.active_from <= date && (!habit.active_to || habit.active_to >= date),
            )
            .map(({ id, target_per_week, done }) => ({
                id,
                target: Math.min(7, target_per_week),
                done: done.has(date),
            }));

        return {
            date,
            due: habits.length,
            done: habits.filter((habit) => habit.done).length,
            habits,
        };
    });
}

/** Today counts only once it is full, so a day still under way doesn't read as a bad one. */
const settled = (days: DayRecord[], today: string) =>
    days.filter((day) => day.date !== today || isFull(day));

/** Percent of the circles that were checked, whatever each habit's target. */
export function share(days: DayRecord[], today: string): number | null {
    const counted = settled(days, today);
    const due = sum(counted.map((day) => day.due));

    return due === 0 ? null : Math.round((sum(counted.map((day) => day.done)) / due) * 100);
}

/**
 * Percent of what each habit's target asks for. One habit can go over 100:
 * five times on a target of four is 125. Among several, going over on one
 * never makes up for missing another.
 */
export function completion(days: DayRecord[], today: string): number | null {
    const thisWeek = mondayOf(today);
    const totals = new Map<number, { done: number; expected: number }>();
    const current = new Map<number, { done: number; expected: number; target: number }>();

    for (const day of settled(days, today)) {
        for (const { id, target, done } of day.habits) {
            const into =
                day.date >= thisWeek
                    ? (current.get(id) ?? { done: 0, expected: 0, target })
                    : (totals.get(id) ?? { done: 0, expected: 0 });

            into.done += done ? 1 : 0;
            into.expected += target / 7;

            if (day.date >= thisWeek) {
                current.set(id, { ...into, target });
            } else {
                totals.set(id, into);
            }
        }
    }

    // Doing a week's share early isn't going over: that takes passing the target itself.
    for (const [id, { done, expected, target }] of current) {
        const total = totals.get(id) ?? { done: 0, expected: 0 };
        totals.set(id, {
            done: total.done + done,
            expected: total.expected + Math.max(expected, Math.min(done, target)),
        });
    }

    const habits = [...totals.values()];
    const expected = sum(habits.map((habit) => habit.expected));
    const done = sum(
        habits.map((habit) =>
            habits.length === 1 ? habit.done : Math.min(habit.done, habit.expected),
        ),
    );

    return expected === 0 ? null : Math.round((done / expected) * 100);
}

export function routinePoints(
    days: DayRecord[],
    measure: 'full' | 'percent',
    grain: Grain,
    today: string,
): Point[] {
    if (days.length === 0) {
        return [];
    }

    return grouped(days, days[0].date, days.at(-1)!.date, grain).map(([bucket, rows]) => {
        const due = rows.some((day) => day.due > 0);

        if (measure === 'percent') {
            // A single day has no weekly target to be measured against.
            return toPoint(bucket, (grain === 'day' ? share : completion)(rows, today));
        }

        return toPoint(bucket, due ? rows.filter(isFull).length : null);
    });
}

/**
 * Weeks that reached a target number of full days: how many of those that are
 * over (or have already made it), and how many in a row up to now.
 */
export function weeksOnTarget(
    days: { date: string; hit: boolean }[],
    target: number,
    today: string,
) {
    const thisWeek = mondayOf(today);
    const counts = new Map<string, number>();

    for (const day of days) {
        const week = mondayOf(day.date);
        counts.set(week, (counts.get(week) ?? 0) + (day.hit ? 1 : 0));
    }

    const weeks = [...counts].sort(([a], [b]) => (a < b ? -1 : 1));
    // A week still under way only counts once it has made it.
    const decided = weeks.filter(([week, count]) => week !== thisWeek || count >= target);
    let streak = 0;

    for (const [, count] of [...decided].reverse()) {
        if (count < target) {
            break;
        }

        streak++;
    }

    return {
        met: decided.filter(([, count]) => count >= target).length,
        above: decided.filter(([, count]) => count > target).length,
        total: decided.length,
        streak,
        current: counts.get(thisWeek) ?? 0,
    };
}

/** How each day of the week goes, as a percentage. */
export function weekdayCompletion(days: DayRecord[], today: string) {
    return WEEKDAYS.map((label, index) => ({
        label,
        value: share(
            days.filter((day) => weekdayOf(day.date) === index),
            today,
        ),
    }));
}

// Workouts ---------------------------------------------------------------------

/** What a workout graph is about: everything, one kind of day, or one exercise. */
export type WorkoutScope = 'all' | ReportWorkout['type'] | number;

export type WorkoutMeasure =
    'sessions' | 'volume' | 'sets' | 'reps' | 'minutes' | 'top' | 'max' | 'seconds';

/** Best of the period rather than its total. */
const BEST: WorkoutMeasure[] = ['top', 'max', 'seconds'];

export function scopedWorkouts(workouts: ReportWorkout[], scope: WorkoutScope): ReportWorkout[] {
    if (scope === 'all') {
        return workouts;
    }

    if (typeof scope === 'string') {
        return workouts.filter((workout) => workout.type === scope);
    }

    return workouts
        .map((workout) => ({
            ...workout,
            sets: workout.sets.filter((set) => set.exercise_id === scope),
        }))
        .filter((workout) => workout.sets.length > 0);
}

/** Epley's estimate of the most you could lift once. Past 12 reps it means little. */
export const oneRepMax = (weight: number, reps: number) =>
    reps === 1 ? weight : weight * (1 + reps / 30);

const best = (values: number[]) => (values.length > 0 ? Math.max(...values) : null);

export function measureWorkouts(workouts: ReportWorkout[], measure: WorkoutMeasure): number | null {
    const sets = workouts.flatMap((workout) => workout.sets);
    const lifts = sets.filter((set) => set.measure === 'reps' && set.weight && set.reps);

    switch (measure) {
        case 'sessions':
            return workouts.length;
        case 'sets':
            return sets.length;
        case 'reps':
            return sum(sets.map((set) => (set.measure === 'reps' ? (set.reps ?? 0) : 0)));
        case 'volume':
            return sum(lifts.map((set) => set.weight! * set.reps!));
        case 'minutes':
            return sum(workouts.map((workout) => workout.minutes ?? 0));
        case 'top':
            return best(lifts.map((set) => set.weight!));
        case 'max': {
            const value = best(
                lifts
                    .filter((set) => set.reps! <= 12)
                    .map((set) => oneRepMax(set.weight!, set.reps!)),
            );

            return value === null ? null : Math.round(value * 10) / 10;
        }
        case 'seconds':
            return best(
                sets.filter((set) => set.measure === 'seconds' && set.reps).map((set) => set.reps!),
            );
    }
}

/**
 * One point per workout day, or per week or month. A week without a workout is
 * a zero for totals, and a gap for bests.
 */
export function workoutPoints(
    workouts: ReportWorkout[],
    measure: WorkoutMeasure,
    grain: Grain,
    from: string,
    to: string,
): Point[] {
    return grouped(workouts, from, to, grain)
        .filter(([, rows]) => grain !== 'day' || rows.length > 0)
        .map(([bucket, rows]) =>
            toPoint(
                bucket,
                rows.length === 0 && BEST.includes(measure) ? null : measureWorkouts(rows, measure),
            ),
        );
}

/** Total up by muscle, by kind of day, or by exercise, biggest first. */
export function workoutBreakdown(
    workouts: ReportWorkout[],
    by: 'muscle' | 'type' | 'exercise',
    measure: WorkoutMeasure,
): { label: string; value: number }[] {
    const parts = new Map<string, ReportWorkout[]>();
    const add = (label: string, workout: ReportWorkout) =>
        parts.set(label, [...(parts.get(label) ?? []), workout]);

    for (const workout of workouts) {
        if (by === 'type') {
            add(workout.type, workout);
            continue;
        }

        const labels = new Set(
            workout.sets.map((set) => (by === 'muscle' ? set.muscle : set.name)),
        );

        for (const label of labels) {
            add(label, {
                ...workout,
                sets: workout.sets.filter(
                    (set) => (by === 'muscle' ? set.muscle : set.name) === label,
                ),
            });
        }
    }

    return [...parts]
        .map(([label, rows]) => ({ label, value: measureWorkouts(rows, measure) ?? 0 }))
        .filter((row) => row.value > 0)
        .sort((a, b) => b.value - a.value);
}

// Weight -----------------------------------------------------------------------

/** The average weigh-in of each week or month. */
export function weightAverages(
    entries: WeightEntry[],
    grain: Grain,
    from: string,
    to: string,
): Point[] {
    return grouped(entries, from, to, grain).map(([bucket, rows]) =>
        toPoint(
            bucket,
            rows.length === 0
                ? null
                : Math.round((sum(rows.map((row) => row.weight)) / rows.length) * 10) / 10,
        ),
    );
}

/** How each average differs from the one before it. */
export function changes(points: Point[]): Point[] {
    let previous: number | null = null;

    return points.map((point) => {
        const value: number | null =
            point.value === null || previous === null
                ? null
                : Math.round((point.value - previous) * 10) / 10;
        previous = point.value ?? previous;

        return { ...point, value };
    });
}

// Pull-ups ---------------------------------------------------------------------

/** The best set in each day, week or month; null where none was logged. */
export function bestPullUps(
    entries: PullUpEntry[],
    grain: Grain,
    from: string,
    to: string,
): Point[] {
    return grouped(entries, from, to, grain).map(([bucket, rows]) =>
        toPoint(bucket, rows.length === 0 ? null : Math.max(...rows.map((row) => row.reps))),
    );
}
