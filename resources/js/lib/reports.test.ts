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
    share,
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
};

describe('routine reports', () => {
    const week = (done: string[], target: number, id = 1) =>
        habit(id, done, { target_per_week: target, active_from: '2027-01-04' });
    const date = (day: number) => `2027-01-${String(day).padStart(2, '0')}`;
    const daysOf = (...habits: RoutineReport['habits']) =>
        routineDays({ habits }, date(4), date(10), 'all');

    it('counts a day full only when every circle is checked, weekly habits too', () => {
        const days = routineDays(report, date(4), date(6), 'all');

        expect(days.map(({ due, done }) => [due, done])).toEqual([
            [2, 1], // habit 2 hadn't started; habit 3, meant 3 times a week, not done
            [3, 3],
            [3, 1],
        ]);
        expect(days.map(isFull)).toEqual([false, true, false]);
    });

    it('never calls a day with nothing due full', () => {
        expect(isFull(routineDays(report, '2026-12-01', '2026-12-01', 'all')[0])).toBe(false);
    });

    it('looks at one routine', () => {
        const days = routineDays(report, date(4), date(6), 'morning');

        expect(days.map(isFull)).toEqual([true, true, true]);
        expect(routinePoints(days, 'full', 'week', date(6)).map(({ value }) => value)).toEqual([3]);
    });

    it('shows going past a habit’s target as more than 100%', () => {
        const gym = (times: number) =>
            completion(daysOf(week([4, 5, 6, 7, 8].slice(0, times).map(date), 4)), '2027-02-01');

        expect(gym(3)).toBe(75);
        expect(gym(4)).toBe(100);
        expect(gym(5)).toBe(125);
    });

    it('never lets extra on one habit make up for missing another', () => {
        const every = [4, 5, 6, 7, 8, 9, 10].map(date);
        const days = daysOf(week(every, 4), week(every.slice(0, 5), 7, 2));

        expect(completion(days, '2027-02-01')).toBe(82); // (4 + 5) of 11
    });

    it('does not call an early start on this week going over', () => {
        const gym = week([4, 5].map(date), 4);
        const days = routineDays({ habits: [gym] }, date(4), date(5), 'all');

        expect(completion(days, date(5))).toBe(100);
    });

    it('leaves a day still under way out of completion', () => {
        const days = routineDays(report, date(4), date(7), 1);

        expect(completion(days, date(7))).toBe(100);
        expect(completion(days, date(8))).toBe(75);
        expect(share(days, date(8))).toBe(75);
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

        expect(weeksOnTarget(days, 1, '2027-01-26').above).toBe(2);
        expect(weeksOnTarget(days, 2, '2027-01-26')).toEqual({
            met: 2,
            above: 0,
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
