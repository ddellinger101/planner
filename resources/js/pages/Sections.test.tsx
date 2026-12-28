import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockApi, renderApp, session, signedIn } from '@/test/helpers';

afterEach(() => vi.unstubAllGlobals());

const withHidden = (hidden_categories: string[]) => ({
    ...session,
    household: { ...session.household, hidden_categories },
});

describe('optional sections', () => {
    it('turns Wedding on from Settings, and the menu follows', async () => {
        let current = withHidden(['wedding']);
        const { calls } = mockApi({
            ...signedIn(),
            'GET /api/me': () => ({ body: current }),
            'PATCH /api/categories/wedding': () => {
                current = withHidden([]);

                return { body: current };
            },
        });

        renderApp('/settings');

        const sections = within(await screen.findByRole('region', { name: 'Sections' }));
        const wedding = sections.getByRole('checkbox', { name: 'Wedding' });
        expect(wedding).not.toBeChecked();
        expect(sections.getByRole('checkbox', { name: 'Other' })).toBeChecked();

        await userEvent.click(screen.getByRole('button', { name: 'More…' }));
        expect(screen.queryByRole('link', { name: 'Wedding' })).not.toBeInTheDocument();

        await userEvent.click(wedding);

        expect(await screen.findByRole('link', { name: 'Wedding' })).toBeInTheDocument();
        expect(wedding).toBeChecked();
        await waitFor(() =>
            expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({ shown: true }),
        );
    });

    it('puts the switch back when it doesn’t save', async () => {
        mockApi({ ...signedIn(), 'PATCH /api/categories/other': { status: 500 } });
        renderApp('/settings');

        const other = await screen.findByRole('checkbox', { name: 'Other' });
        await userEvent.click(other);

        expect(await screen.findByText('That didn’t save. Please try again.')).toBeInTheDocument();
        await waitFor(() => expect(other).toBeChecked());
    });

    it('explains itself at the Wedding address while Wedding is off', async () => {
        mockApi({ ...signedIn(), 'GET /api/me': { body: withHidden(['wedding']) } });
        renderApp('/wedding');

        expect(await screen.findByText('Wedding is turned off')).toBeInTheDocument();
    });
});
