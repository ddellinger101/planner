import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dumbbell, GlassWater, Sparkles, Star, Sunrise, Toothbrush, WineOff } from 'lucide-react';
import { iconOf } from '@/lib/habitIcons';
import { mockApi, renderApp, session, signedIn } from '@/test/helpers';

afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.palette;
});

const me = (changes: object) => ({ ...session, user: { ...session.user, ...changes } });

describe('habit icons', () => {
    const habit = (title: string, icon: string | null = null) => ({
        title,
        icon,
        routine: 'anytime' as const,
    });

    it('suit the habit’s name until one is chosen', () => {
        expect(iconOf(habit('Floss'))).toBe(Toothbrush);
        expect(iconOf(habit('Gym 4x'))).toBe(Dumbbell);
        expect(iconOf(habit('Drink water'))).toBe(GlassWater);
        expect(iconOf(habit('No alcohol'))).toBe(WineOff);
        expect(iconOf(habit('Zzyzx'))).toBe(Sparkles);
        expect(iconOf({ ...habit('Zzyzx'), routine: 'morning' })).toBe(Sunrise);
        expect(iconOf(habit('Floss', 'star'))).toBe(Star);
        // One from a later version, or a typo, falls back to the name.
        expect(iconOf(habit('Floss', 'unheard-of'))).toBe(Toothbrush);
    });

    it('are chosen in the habit’s editor', async () => {
        const { calls } = mockApi({ ...signedIn(), 'POST /api/habits': { status: 201, body: {} } });

        renderApp('/routines');
        await userEvent.click(
            within(await screen.findByRole('region', { name: 'Anytime' })).getByRole('button', {
                name: 'Add a habit',
            }),
        );
        const dialog = within(screen.getByRole('dialog', { name: 'New habit' }));
        expect(dialog.getByRole('radio', { name: 'Automatic, from its name' })).toBeChecked();

        fireEvent.change(dialog.getByLabelText('Habit'), { target: { value: 'Band' } });
        await userEvent.click(dialog.getByRole('radio', { name: 'Guitar' }));
        await userEvent.click(dialog.getByRole('button', { name: 'Add habit' }));

        await waitFor(() =>
            expect(calls.find((call) => call.method === 'POST')?.body).toMatchObject({
                title: 'Band',
                icon: 'guitar',
            }),
        );
    });
});

describe('colors', () => {
    it('change from the menu at once, leaving the theme alone', async () => {
        let current = me({ theme: 'clean' });
        const { calls } = mockApi({
            ...signedIn(),
            'GET /api/me': () => ({ body: current }),
            'PATCH /api/me': ({ body }) => {
                current = me({ theme: 'clean', ...(body as object) });

                return { body: current };
            },
        });

        renderApp('/settings');
        const rail = within((await screen.findAllByRole('navigation', { name: 'Main' }))[0]);
        await userEvent.click(rail.getByRole('button', { name: 'Colors' }));
        const dialog = within(screen.getByRole('dialog', { name: 'Colors' }));
        await userEvent.click(dialog.getByRole('radio', { name: /Christmas/ }));

        await waitFor(() =>
            expect(document.documentElement.dataset).toMatchObject({
                theme: 'clean',
                palette: 'christmas',
            }),
        );
        expect(window.localStorage.getItem('planner.palette')).toBe('christmas');
        await waitFor(() =>
            expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
                palette: 'christmas',
            }),
        );
    });

    it('go back if they didn’t save', async () => {
        mockApi({ ...signedIn(), 'PATCH /api/me': { status: 500, body: {} } });

        renderApp('/settings');
        await userEvent.click(await screen.findByRole('radio', { name: /Halloween/ }));

        expect(await screen.findByText(/That didn’t save/)).toBeInTheDocument();
        await waitFor(() => expect(document.documentElement.dataset.palette).toBe('theme'));
    });
});

describe('My Theme', () => {
    it('draws its background, and offers the choice of it only there', async () => {
        mockApi({ ...signedIn(), 'GET /api/me': { body: me({ theme: 'mine' }) } });

        const { container, unmount } = renderApp('/settings');
        const choice = await screen.findByLabelText('Background');
        expect(container.querySelector('.backdrop svg')).toBeInTheDocument();
        // No photo has been uploaded, so there isn't one to choose.
        expect(within(choice).queryByRole('option', { name: 'My photo' })).not.toBeInTheDocument();
        unmount();

        mockApi(signedIn());
        const other = renderApp('/settings');
        await screen.findByRole('region', { name: 'Appearance' });
        expect(screen.queryByLabelText('Background')).not.toBeInTheDocument();
        expect(other.container.querySelector('.backdrop')).not.toBeInTheDocument();
    });

    it('shows a person’s own photo', async () => {
        mockApi({
            ...signedIn(),
            'GET /api/me': {
                body: me({ theme: 'mine', background: 'photo', background_photo: '1-abc.jpg' }),
            },
        });

        const { container } = renderApp('/settings');
        await screen.findByLabelText('Background');

        expect(container.querySelector<HTMLElement>('.backdrop-photo')?.style.backgroundImage).toBe(
            'url("/api/me/background?v=1-abc.jpg")',
        );
        expect(screen.getByRole('button', { name: 'Remove photo' })).toBeInTheDocument();
    });
});
