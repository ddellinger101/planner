import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeItem, mockApi, renderApp, signedIn } from '@/test/helpers';

afterEach(() => vi.unstubAllGlobals());

const goal = (id: number, title: string, due_date: string, status: 'open' | 'done' = 'open') =>
    makeItem({
        id,
        title,
        scope: 'month',
        period_key: due_date.slice(0, 7),
        due_date,
        status,
        category_id: 3,
        assignee_user_id: null,
    });

describe('wedding report', () => {
    it('shows progress, what slipped and what is next, and checks things off', async () => {
        let budget = goal(2, 'Set the budget', '2020-01-31');
        const { calls } = mockApi({
            ...signedIn(),
            'GET /api/reports/wedding': () => ({
                body: {
                    category_id: 3,
                    date: '2099-08-21',
                    title: 'Our wedding day',
                    items: [
                        goal(1, 'Book the venue', '2020-01-31', 'done'),
                        budget,
                        goal(3, 'Send invitations', '2099-06-01'),
                        goal(4, 'Get married!', '2099-08-21'),
                    ],
                },
            }),
            'PATCH /api/items/2': () => {
                budget = { ...budget, status: 'done' };

                return { body: budget };
            },
        });

        renderApp('/wedding');

        expect(await screen.findByText(/days to go/)).toBeInTheDocument();
        expect(screen.getByRole('img', { name: '25% done: 1 of 4' })).toBeInTheDocument();
        expect(screen.getByText('1 behind')).toBeInTheDocument();

        const catchUp = screen.getByRole('region', { name: 'Catch up' });
        expect(catchUp).toHaveTextContent('Set the budget');
        expect(screen.getByRole('region', { name: 'Coming up' })).toHaveTextContent(
            'Send invitations',
        );

        await userEvent.click(screen.getByRole('checkbox', { name: 'Set the budget' }));

        await waitFor(() =>
            expect(calls.find((call) => call.path === '/api/items/2')?.body).toEqual({
                status: 'done',
            }),
        );
        expect(await screen.findByText('On track')).toBeInTheDocument();
    });

    it('sends the old Reports address to the Wedding page', async () => {
        mockApi({
            ...signedIn(),
            'GET /api/reports/wedding': {
                body: { category_id: 3, date: null, title: null, items: [] },
            },
        });
        renderApp('/reports/wedding');

        expect(await screen.findByText('No wedding tasks yet')).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Weight' })).not.toBeInTheDocument();
    });
});
