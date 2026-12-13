import { describe, expect, it } from 'vitest';
import { makeItem } from '@/test/helpers';
import { checklist, cheer, daysUntil, dueOf, milestones, months, pace } from './wedding';

const goal = (id: number, period_key: string, overrides = {}) =>
    makeItem({
        id,
        scope: 'month',
        period_key,
        due_date: null,
        assignee_user_id: null,
        ...overrides,
    });

describe('wedding report arithmetic', () => {
    it('takes the due date, or else the end of the period', () => {
        expect(dueOf(goal(1, '2027-02', { due_date: '2027-02-14' }))).toBe('2027-02-14');
        expect(dueOf(goal(1, '2027-02'))).toBe('2027-02-28');
    });

    it('counts month goals and standalone tasks, not tasks pulled from a goal', () => {
        const items = [
            makeItem({ id: 1, scope: 'year', period_key: '2027' }),
            goal(2, '2027-01'),
            makeItem({
                id: 3,
                period_key: '2027-01-05',
                due_date: '2027-01-05',
                parent_item_id: 2,
            }),
            makeItem({ id: 4, period_key: '2027-01-06', due_date: '2027-01-06' }),
        ];

        expect(checklist(items).map((item) => item.id)).toEqual([4, 2]);
    });

    it('is behind while anything is past its date, and ahead when work is early', () => {
        const tasks = [
            goal(1, '2026-12', { status: 'done' }),
            goal(2, '2027-01'),
            goal(3, '2027-02', { status: 'done' }),
        ];

        expect(pace(tasks, '2027-01-15')).toMatchObject({
            done: 2,
            expected: 1,
            late: 0,
            ahead: 1,
            state: 'ahead',
        });
        expect(pace(tasks, '2027-02-01')).toMatchObject({ expected: 2, late: 1, state: 'behind' });
        // Due today isn't late yet.
        expect(pace([goal(1, '2027-01', { due_date: '2027-01-15' })], '2027-01-15').state).toBe(
            'on-track',
        );
        expect(pace([goal(1, '2027-01', { status: 'done' })], '2027-03-01').state).toBe('complete');
    });

    it('lays out every month between the first and last, empty ones too', () => {
        const columns = months(
            [goal(1, '2026-12'), goal(2, '2027-03', { status: 'done' })],
            '2027-01-10',
        );

        expect(columns.map((column) => column.key)).toEqual([
            '2026-12',
            '2027-01',
            '2027-02',
            '2027-03',
        ]);
        expect(columns[0]).toMatchObject({ late: 1, isPast: true });
        expect(columns[1]).toMatchObject({ isCurrent: true, tasks: [] });
        expect(columns[3].done).toBe(1);
    });

    it('rolls checklist progress up to quarter and year goals', () => {
        const year = makeItem({ id: 1, scope: 'year', period_key: '2027' });
        const quarter = makeItem({
            id: 2,
            scope: 'quarter',
            period_key: '2027-Q1',
            parent_item_id: 1,
        });
        const tasks = [
            goal(3, '2027-01', { parent_item_id: 2, status: 'done' }),
            goal(4, '2027-02', { parent_item_id: 2 }),
        ];

        expect(
            milestones([year, quarter, ...tasks], tasks).map(({ goal, done, total }) => [
                goal.id,
                done,
                total,
            ]),
        ).toEqual([
            [2, 1, 2],
            [1, 1, 2],
        ]);
    });

    it('counts days and finds something kind to say', () => {
        expect(daysUntil('2027-08-21', '2026-12-13')).toBe(251);
        expect(cheer(pace([goal(1, '2027-01')], '2027-03-01'), 100)).toMatch(/One thing slipped/);
    });
});
