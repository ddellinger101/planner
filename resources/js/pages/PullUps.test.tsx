import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PullUpEntry } from '@/api/pullUps';
import { todayPeriod } from '@/lib/period';
import { addDays } from '@/lib/reports';
import { mockApi, renderApp, signedIn } from '@/test/helpers';

afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
});

const today = todayPeriod('day', 'America/New_York').key;

/** A server that remembers what is logged. */
function server(start: PullUpEntry[] = []) {
    let entries = start;

    return mockApi({
        ...signedIn(),
        'GET /api/pull-ups': () => ({ body: entries }),
        'POST /api/pull-ups': ({ body }) => {
            const entry = { id: 99, ...(body as Omit<PullUpEntry, 'id'>) };
            entries = [...entries.filter(({ date }) => date !== entry.date), entry];

            return { body: entry };
        },
        'DELETE /api/pull-ups/1': () => {
            entries = entries.filter(({ id }) => id !== 1);

            return { status: 204 };
        },
        'PATCH /api/reports/settings': { body: {} },
    });
}

const past = [
    { id: 1, date: addDays(today, -4), reps: 9 },
    { id: 2, date: addDays(today, -2), reps: 7 },
];

describe('pull-ups', () => {
    it('logs today’s best set at the top of the Workout page', async () => {
        const { calls } = server(past);

        renderApp('/workout');
        const card = await screen.findByRole('region', { name: 'Pull-ups' });
        // The best so far counts toward the goal, not the latest.
        const progress = await within(card).findByRole('progressbar');
        expect(progress).toHaveAttribute('aria-valuetext', '9 of 20');
        expect(card).toHaveTextContent('11 to go');
        expect(card).toHaveTextContent('Goal 20 by Dec 31, 2027');

        const field = within(card).getByLabelText('Most in one set today');
        expect(field).toHaveValue(null);
        await userEvent.type(field, '4.5');
        expect(within(card).getByRole('button', { name: 'Save' })).toBeDisabled();
        await userEvent.clear(field);
        await userEvent.type(field, '12{Enter}');

        expect(await within(card).findByRole('button', { name: 'Saved' })).toBeDisabled();
        expect(field).toHaveValue(12);
        expect(progress).toHaveAttribute('aria-valuetext', '12 of 20');
        expect(calls.find((call) => call.method === 'POST')!.body).toEqual({
            date: today,
            reps: 12,
        });
    });

    it('says when the goal is reached', async () => {
        server([{ id: 1, date: today, reps: 21 }]);

        renderApp('/workout');
        expect(await screen.findByText(/Goal reached!/)).toBeInTheDocument();
    });

    it('keeps what was typed when it doesn’t save', async () => {
        mockApi({ ...signedIn(), 'POST /api/pull-ups': { status: 500 } });

        renderApp('/workout');
        const field = await screen.findByLabelText('Most in one set today');
        await waitFor(() => expect(field).toBeEnabled());
        await userEvent.type(field, '8{Enter}');
        expect(await screen.findByText(/didn’t save/)).toBeInTheDocument();
        expect(field).toHaveValue(8);
    });

    it('has a report with the graph, the history and the goal', async () => {
        const { calls } = server(past);

        renderApp('/reports/pull-ups');
        expect(await screen.findByRole('link', { name: 'Pull-ups' })).toHaveAttribute(
            'aria-current',
            'page',
        );
        expect(await screen.findByRole('img', { name: /Latest: 7 pull-ups/ })).toBeInTheDocument();
        expect(screen.getByText('Goal 20')).toBeInTheDocument();
        expect(screen.getAllByRole('row')).toHaveLength(3);

        const goal = screen.getByRole('form', { name: 'Your goal' });
        const reps = within(goal).getByLabelText('In one set');
        await userEvent.clear(reps);
        await userEvent.type(reps, '25');
        await userEvent.click(within(goal).getByRole('button', { name: 'Save goal' }));
        expect(calls.find((call) => call.method === 'PATCH')!.body).toEqual({
            pull_ups_target: 25,
            pull_ups_by: '2027-12-31',
        });

        await userEvent.click(screen.getAllByRole('button', { name: /^Delete the entry/ })[1]);
        await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2));
    });
});
