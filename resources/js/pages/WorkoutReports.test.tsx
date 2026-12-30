import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Exercise, Workout, WorkoutRoutine } from '@/api/workouts';
import { todayPeriod } from '@/lib/period';
import { weekdayOf } from '@/lib/reports';
import { mockApi, renderApp, signedIn } from '@/test/helpers';

afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
});

const today = todayPeriod('day', 'America/New_York').key;
const exercise = (id: number, name: string): Exercise => ({
    id,
    source: 'free-exercise-db',
    name,
    category: 'strength',
    force: 'push',
    level: 'beginner',
    mechanic: 'compound',
    equipment: 'barbell',
    muscle: 'chest',
    secondary_muscles: [],
    instructions: ['Lift it.'],
    images: [],
});
const bench = exercise(1, 'Bench Press');
const fly = exercise(2, 'Cable Fly');
const lastSets = {
    date: '2026-01-05',
    sets: [{ weight: 135, reps: 8, measure: 'reps' as const }],
};
const push: WorkoutRoutine = {
    id: 5,
    name: 'Push',
    type: 'push',
    weekdays: [weekdayOf(today) + 1],
    slots: [
        {
            id: 50,
            exercise_id: 1,
            exercise: bench,
            sets: 1,
            reps: 8,
            measure: 'reps',
            increment: 5,
            last: lastSets,
        },
    ],
};
const session: Workout = {
    id: 9,
    workout_routine_id: 5,
    name: 'Push',
    type: 'push',
    date: today,
    started_at: `${today}T12:00:00Z`,
    finished_at: null,
    minutes: null,
    exercises: [
        {
            exercise: bench,
            measure: 'reps',
            last: lastSets,
            sets: [{ weight: 140, reps: 8, done: false }],
        },
    ],
};
const api = (extra = {}) => ({
    ...signedIn(),
    'GET /api/workout-routines': { body: [push] },
    'GET /api/workouts/9': { body: session },
    'PUT /api/workouts/9': { body: session },
    'POST /api/workouts': { status: 201, body: session },
    'GET /api/exercises/1/alternatives': { body: [{ exercise: fly, last: null }] },
    ...extra,
});

describe('workouts', () => {
    it('starts with an increase over last time', async () => {
        const { calls } = mockApi(api());

        renderApp('/workout');
        await userEvent.click(await screen.findByRole('button', { name: 'Start Push' }));
        const sheet = screen.getByRole('dialog', { name: 'Start Push' });
        expect(sheet).toHaveTextContent('Jan 5: 135 lb × 8');
        await userEvent.click(within(sheet).getByRole('button', { name: '+5 lb on Bench Press' }));
        await userEvent.click(within(sheet).getByRole('button', { name: 'Start workout' }));

        await screen.findByRole('textbox', { name: 'Set 1 weight' });
        expect(calls.find((call) => call.method === 'POST')!.body).toEqual({
            routine_id: 5,
            date: today,
            slots: [{ id: 50, exercise_id: 1, increase: 5 }],
        });
    });

    it('mixes it up with fresh exercises, and back', async () => {
        const { calls } = mockApi(api());

        renderApp('/workout?start=5');
        const sheet = await screen.findByRole('dialog', { name: 'Start Push' });
        await userEvent.click(within(sheet).getByRole('button', { name: 'Mix it up' }));
        expect(await within(sheet).findByText('In place of Bench Press')).toBeInTheDocument();
        expect(
            calls.find((call) => call.path.endsWith('/alternatives'))!.query.getAll('except[]'),
        ).toContain('1');
        // Nothing to go up from on something never done.
        expect(within(sheet).queryByRole('button', { name: /on Cable Fly/ })).toBeNull();

        await userEvent.click(
            within(sheet).getByRole('button', { name: 'Go back to Bench Press' }),
        );
        expect(
            within(sheet).getByRole('button', { name: '+5 lb on Bench Press' }),
        ).toBeInTheDocument();
    });

    it('saves sets as they are checked off, then finishes', async () => {
        const { calls } = mockApi(api());

        renderApp('/workout/9');
        const weight = await screen.findByRole('textbox', { name: 'Set 1 weight' });
        await userEvent.clear(weight);
        await userEvent.type(weight, '142.5');
        await userEvent.click(screen.getByRole('checkbox', { name: 'Set 1 done' }));

        const saved = { weight: 142.5, reps: 8, done: true };
        await waitFor(
            () =>
                expect(calls.filter((call) => call.method === 'PUT').at(-1)?.body).toEqual({
                    exercises: [{ exercise_id: 1, measure: 'reps', sets: [saved] }],
                }),
            { timeout: 3000 },
        );
        await waitFor(() => expect(window.localStorage.getItem('planner.workout.9')).toBeNull());

        await userEvent.click(screen.getByRole('button', { name: 'Finish workout' }));
        expect(
            await screen.findByRole('heading', { level: 1, name: 'Reports' }),
        ).toBeInTheDocument();
        expect(calls.filter((call) => call.method === 'PUT').at(-1)!.body).toMatchObject({
            finish: true,
            date: today,
        });
    });

    it('keeps what could not be saved, and takes it up again', async () => {
        mockApi(api({ 'PUT /api/workouts/9': { status: 500 } }));

        const { unmount } = renderApp('/workout/9');
        await userEvent.click(await screen.findByRole('checkbox', { name: 'Set 1 done' }));
        expect(await screen.findByText(/not saved yet/, {}, { timeout: 3000 })).toBeInTheDocument();
        unmount();

        // Still failing, so only the draft can be what shows.
        const { calls } = mockApi(api({ 'PUT /api/workouts/9': { status: 500 } }));
        renderApp('/workout/9');
        expect(await screen.findByRole('checkbox', { name: 'Set 1 done' })).toBeChecked();
        await waitFor(() =>
            expect(calls.filter((call) => call.method === 'PUT')).not.toHaveLength(0),
        );
    });

    it('never lays a leftover draft over a finished workout', async () => {
        window.localStorage.setItem('planner.workout.9', '[]');
        const { calls } = mockApi(
            api({
                'GET /api/workouts/9': {
                    body: { ...session, finished_at: `${today}T13:00:00Z` },
                },
            }),
        );

        renderApp('/workout/9');
        expect(await screen.findByRole('textbox', { name: 'Set 1 weight' })).toBeInTheDocument();
        expect(calls.filter((call) => call.method === 'PUT')).toHaveLength(0);
    });

    it('saves a routine straight from the list of exercises', async () => {
        const { calls } = mockApi(
            api({
                'GET /api/exercises': { body: { total: 2, exercises: [bench, fly] } },
                'PUT /api/workout-routines/5': { body: push },
            }),
        );

        renderApp('/workout');
        await userEvent.click(await screen.findByRole('button', { name: 'Edit Push' }));
        await userEvent.click(screen.getByRole('button', { name: 'Add exercises' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Add Cable Fly' }));
        await userEvent.click(screen.getByRole('button', { name: 'Save routine' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(calls.find((call) => call.method === 'PUT')!.body).toMatchObject({
            slots: [{ exercise_id: 1 }, { exercise_id: 2 }],
        });
    });

    it('goes back to the routine when the list of exercises is closed', async () => {
        mockApi(api({ 'GET /api/exercises': { body: { total: 2, exercises: [bench, fly] } } }));

        renderApp('/workout');
        await userEvent.click(await screen.findByRole('button', { name: 'New routine' }));
        await userEvent.click(screen.getByRole('button', { name: 'Add exercises' }));
        expect(screen.getByRole('button', { name: 'Save routine' })).toBeDisabled();
        await userEvent.click(await screen.findByRole('button', { name: 'Add Cable Fly' }));
        await userEvent.click(screen.getByRole('button', { name: 'Close' }));

        const sheet = screen.getByRole('dialog', { name: 'New routine' });
        expect(within(sheet).getByText('Cable Fly')).toBeInTheDocument();
    });

    it('builds a routine from the exercise database', async () => {
        const { calls } = mockApi(
            api({
                'GET /api/workout-routines': { body: [] },
                'GET /api/exercises': { body: { total: 2, exercises: [bench, fly] } },
                'POST /api/workout-routines': { status: 201, body: push },
            }),
        );

        renderApp('/workout');
        await userEvent.click(await screen.findByRole('button', { name: 'New routine' }));
        await userEvent.click(screen.getByRole('radio', { name: 'Legs' }));
        expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Legs');
        await userEvent.click(screen.getByRole('button', { name: 'Wednesday' }));
        await userEvent.click(screen.getByRole('button', { name: 'Add exercises' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Add Cable Fly' }));
        await userEvent.click(screen.getByRole('button', { name: 'Back to routine (1)' }));
        await userEvent.click(screen.getByRole('button', { name: 'Save routine' }));

        await waitFor(() =>
            expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
                name: 'Legs',
                type: 'legs',
                weekdays: [3],
                slots: [{ exercise_id: 2, sets: 3, reps: 10, measure: 'reps', increment: 5 }],
            }),
        );
    });

    it('puts the day’s routine on the Day view', async () => {
        mockApi(api());

        renderApp(`/day/${today}`);
        const card = await screen.findByRole('region', { name: 'Workout' });

        expect(within(card).getByRole('link', { name: 'Start' })).toHaveAttribute(
            'href',
            '/workout?start=5',
        );
    });
});

describe('reports', () => {
    const routines = {
        habits: [
            {
                id: 1,
                title: 'Floss',
                routine: 'morning',
                target_per_week: 7,
                active_from: today,
                active_to: null,
                done: [today],
            },
        ],
    };

    it('shows full days against the target, in every view', async () => {
        const { calls } = mockApi({
            ...signedIn(),
            'GET /api/reports/routines': { body: routines },
            'PATCH /api/reports/settings': {
                body: { full_days_target: 5, workouts_target: 4 },
            },
        });

        renderApp('/reports');
        expect((await screen.findByText('This week')).parentElement).toHaveTextContent('1 of 3');
        expect(screen.getByRole('img', { name: /^Full days/ })).toBeInTheDocument();

        for (const [view, role, name] of [
            ['Line', 'img', /^Full days/],
            ['Calendar', 'table', 'Full days by date'],
            ['Weekdays', 'list', 'Completion by weekday'],
            ['Compare', 'list', 'Completion by habit'],
            ['Table', 'table', ''],
        ] as const) {
            await userEvent.click(screen.getByRole('button', { name: view }));
            expect(screen.getByRole(role, name ? { name } : undefined)).toBeInTheDocument();
        }

        await userEvent.selectOptions(
            screen.getByRole('combobox', { name: 'Full days a week' }),
            '5',
        );
        expect(calls.find((call) => call.method === 'PATCH')!.body).toEqual({
            full_days_target: 5,
        });
    });

    it('moves the old Weight address to its report', async () => {
        mockApi(signedIn());

        renderApp('/weight');

        expect(
            await screen.findByRole('heading', { level: 1, name: 'Reports' }),
        ).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Weight' })).toHaveAttribute(
            'aria-current',
            'page',
        );
    });

    it('follows one exercise, workout by workout', async () => {
        const set = {
            exercise_id: 1,
            name: 'Bench Press',
            muscle: 'chest',
            weight: 135,
            reps: 8,
            measure: 'reps',
        };
        mockApi({
            ...signedIn(),
            'GET /api/reports/workouts': {
                body: [
                    { id: 1, date: today, name: 'Push', type: 'push', minutes: 40, sets: [set] },
                ],
            },
        });

        renderApp('/reports/workouts');
        await userEvent.selectOptions(
            await screen.findByRole('combobox', { name: 'Show' }),
            'Bench Press',
        );

        expect(
            screen.getByRole('img', { name: /^Heaviest set.*Latest: 135 lb/ }),
        ).toBeInTheDocument();
    });
});
