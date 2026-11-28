import { describe, expect, it } from 'vitest';
import type { ReportSet, ReportWorkout, RoutineReport } from '@/api/reports';
import { ticksFor } from '@/components/reports/charts';
import {
    buckets,
    changes,
    completion,
    isFull,
    measureWorkouts,
    rangeStart,
    routineDays,
    routinePoints,
    scopedWorkouts,
    weekdayOf,
    weeksOnTarget,
    weightAverages,
    workoutBreakdown,
    workoutPoints,
} from './reports';

// 2027-01-04 is a Monday.
const habit = (id: number, done: string[], extra = {}) => ({
    id,
    title: `Habit ${id}`,
    routine: 'morning' as const,
    target_per_week: 7,
    active_from: '2027-01-01',
    active_to: null,
    done,
    ...extra,
});

const report: RoutineReport = {
    habits: [
        habit(1, ['2027-01-04', '2027-01-05', '2027-01-06']),
        habit(2, ['2027-01-04', '2027-01-05'], { routine: 'evening', active_from: '2027-01-05' }),
        habit(3, ['2027-01-05'], { routine: 'anytime', target_per_week: 3 }),
    ],
    tasks: [
        { date: '2027-01-05', routine: 'morning', total: 1, done: 1 },
        { date: '2027-01-06', routine: 'morning', total: 2, done: 1 },
    ],
};

describe('routine reports', () => {
    it('counts a day full when every habit and routine task is done', () => {
        const days = routineDays(report, '2027-01-04', '2027-01-06', 'all', true);

        expect(days.map(({ due, done }) => [due, done])).toEqual([
            [2, 1], // habit 2 hadn't started; habit 3 not done
            [4, 4],
            [5, 2],
        ]);
        expect(days.map(isFull)).toEqual([false, true, false]);
    });

    it('can leave out habits that are only for some days', () => {
        const days = routineDays(report, '2027-01-04', '2027-01-06', 'all', false);

        expect(days.map(isFull)).toEqual([true, true, false]);
        // ...but not when the graph is about that habit.
        expect(routineDays(report, '2027-01-05', '2027-01-05', 3, false)[0].due).toBe(1);
    });

    it('never calls a day with nothing due full', () => {
        expect(isFull(routineDays(report, '2026-12-01', '2026-12-01', 'all', true)[0])).toBe(false);
    });

    it('looks at one routine, with its tasks', () => {
        const days = routineDays(report, '2027-01-04', '2027-01-06', 'morning', true);

        expect(days.map(({ due, done }) => [due, done])).toEqual([
            [1, 1],
            [2, 2],
            [3, 2],
        ]);
        expect(
            routinePoints(days, 'full', 'week', '2027-01-06').map((point) => point.value),
        ).toEqual([2]);
    });

    it('measures a few-times-a-week habit against its own target', () => {
        const three = habit(1, ['2027-01-04', '2027-01-06', '2027-01-08'], { target_per_week: 3 });
        const days = routineDays(
            { habits: [three], tasks: [] },
            '2027-01-04',
            '2027-01-10',
            'all',
            true,
        );

        expect(completion(days, '2027-02-01')).toBe(100);
    });

    it('leaves a day still under way out of completion', () => {
        const days = routineDays(report, '2027-01-04', '2027-01-06', 1, true);
        const missed = [...days, { date: '2027-01-07', due: 1, done: 0, expected: 1 }];

        expect(completion(missed, '2027-01-07')).toBe(100);
        expect(completion(missed, '2027-01-08')).toBe(75);
    });

    it('counts weeks on target, not failing the one under way', () => {
        const day = (date: string, hit = true) => ({ date, hit });
        const days = [
            day('2027-01-04'),
            day('2027-01-05'),
            day('2027-01-11'),
            day('2027-01-18'),
            day('2027-01-24'),
            day('2027-01-25'),
        ];

        expect(weeksOnTarget(days, 2, '2027-01-26')).toEqual({
            met: 2,
            total: 3,
            streak: 1,
            current: 1,
        });
    });
});

describe('workout reports', () => {
    const set = (extra: Partial<ReportSet> = {}): ReportSet => ({
        exercise_id: 1,
        name: 'Bench',
        muscle: 'chest',
        weight: 100,
        reps: 10,
        measure: 'reps',
        ...extra,
    });
    const workout = (id: number, date: string, sets: ReportSet[]): ReportWorkout => ({
        id,
        date,
        name: 'Push',
        type: 'push',
        minutes: 45,
        sets,
    });
    const plank = set({
        exercise_id: 2,
        name: 'Plank',
        muscle: 'abdominals',
        weight: null,
        reps: 60,
        measure: 'seconds',
    });
    const list = [
        workout(1, '2027-01-04', [set(), set({ weight: 120, reps: 5 }), plank]),
        workout(2, '2027-01-18', [set({ weight: 125, reps: 1 })]),
    ];

    it('adds up weight and reps, leaving holds out of both', () => {
        expect(measureWorkouts(list, 'volume')).toBe(1000 + 600 + 125);
        expect(measureWorkouts(list, 'reps')).toBe(16);
        expect(measureWorkouts(list, 'sets')).toBe(4);
        expect(measureWorkouts(list, 'seconds')).toBe(60);
        expect(measureWorkouts(list, 'top')).toBe(125);
        expect(measureWorkouts(list, 'max')).toBe(140);
        expect(measureWorkouts([], 'top')).toBeNull();
    });

    it('shows an empty week as zero for totals and as a gap for bests', () => {
        const values = (measure: 'sessions' | 'top') =>
            workoutPoints(list, measure, 'week', '2027-01-04', '2027-01-20').map(
                (point) => point.value,
            );

        expect(values('sessions')).toEqual([1, 0, 1]);
        expect(values('top')).toEqual([120, null, 125]);
        expect(workoutPoints(list, 'top', 'day', '2027-01-04', '2027-01-20')).toHaveLength(2);
    });

    it('narrows to one exercise and breaks down by muscle', () => {
        expect(scopedWorkouts(list, 2)).toHaveLength(1);
        expect(scopedWorkouts(list, 'pull')).toHaveLength(0);
        expect(workoutBreakdown(list, 'muscle', 'sets')).toEqual([
            { label: 'chest', value: 3 },
            { label: 'abdominals', value: 1 },
        ]);
    });
});

describe('weight reports', () => {
    it('averages by week and compares with the last week that has one', () => {
        const averages = weightAverages(
            [
                { id: 1, date: '2027-01-04', weight: 182, unit: 'lb' },
                { id: 2, date: '2027-01-06', weight: 181, unit: 'lb' },
                { id: 3, date: '2027-01-18', weight: 180, unit: 'lb' },
            ],
            'week',
            '2027-01-04',
            '2027-01-20',
        );

        expect(averages.map((point) => point.value)).toEqual([181.5, null, 180]);
        expect(changes(averages).map((point) => point.value)).toEqual([null, null, -1.5]);
    });
});

describe('ranges and axes', () => {
    it('starts ranges where they say', () => {
        expect(rangeStart('YTD', '2027-03-05')).toBe('2027-01-01');
        expect(rangeStart('1M', '2027-03-31')).toBe('2027-03-01');
        expect(rangeStart('All', '2027-03-31')).toBeNull();
    });

    it('crosses the year and daylight saving without losing a week', () => {
        expect(buckets('2026-12-30', '2027-01-12', 'week')).toHaveLength(3);
        expect(buckets('2027-03-08', '2027-03-21', 'day')).toHaveLength(14);
        expect(weekdayOf('2027-01-04')).toBe(0);
        expect(weekdayOf('2027-01-10')).toBe(6);
    });

    it('covers the data with round ticks', () => {
        expect(ticksFor(0, 7, true)).toEqual([0, 2, 4, 6, 8]);
        expect(ticksFor(0, 1, true)).toEqual([0, 1]);
        expect(ticksFor(0, 100, false)).toEqual([0, 50, 100]);
        expect(ticksFor(-1.5, 0.5, false).at(0)).toBeLessThanOrEqual(-1.5);
    });
});
