import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { todayPeriod } from '@/lib/period';
import { makeItem, mockApi, renderApp, session, signedIn } from '@/test/helpers';

afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
});

const today = todayPeriod('day', 'America/New_York').key;
const region = (name: string) => screen.findByRole('region', { name });

const habit = (id: number, title: string, routine: string, extra = {}) => ({
    id,
    user_id: 1,
    title,
    icon: null,
    color: null,
    routine,
    target_per_week: 7,
    active_from: '2026-01-01',
    active_to: null,
    checks: [],
    ...extra,
});

const habits = [habit(1, 'Read', 'evening'), habit(2, 'Floss', 'morning')];

/** The way everyone starts: routines off. */
const off = (items: Parameters<typeof signedIn>[0] = []) => ({
    ...signedIn(items),
    'GET /api/me': { body: { ...session, user: { ...session.user, routines_enabled: false } } },
    'GET /api/habits': { body: habits },
});

it('lists every habit together, in one order, and calls the page Habits', async () => {
    const { calls } = mockApi({ ...off(), 'POST /api/habits/reorder': { status: 204 } });

    renderApp('/routines');
    expect(await screen.findByRole('heading', { level: 1, name: 'Habits' })).toBeInTheDocument();

    const list = within(await region('Your habits'));
    await list.findByText('Floss');
    expect(screen.queryByText('Morning routine')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Habits' }).length).toBeGreaterThan(0);

    // Past the line between what used to be two routines.
    await userEvent.click(list.getByRole('button', { name: 'Move Floss up' }));
    await waitFor(() =>
        expect(calls.find((call) => call.path === '/api/habits/reorder')?.body).toEqual({
            ids: [2, 1],
        }),
    );

    await userEvent.click(list.getByRole('button', { name: 'Add a habit' }));
    expect(
        within(screen.getByRole('dialog')).queryByRole('radio', { name: 'Morning' }),
    ).not.toBeInTheDocument();
});

it('shows a routine’s tasks as ordinary ones, so none go missing', async () => {
    mockApi(off([makeItem({ id: 5, title: 'Make the bed', routine: 'morning' })]));

    renderApp('/day/2027-01-04');
    const box = within(await region('Personal'));

    expect(await box.findByRole('checkbox', { name: 'Make the bed' })).toBeInTheDocument();
    const card = within(await region('Habits'));
    expect(
        (await card.findAllByRole('checkbox')).map((box) => box.getAttribute('aria-label')),
    ).toEqual(['Read', 'Floss']);
    expect(card.queryByRole('textbox')).not.toBeInTheDocument();
});

it('keeps a task’s routine when the task is edited', async () => {
    const { calls } = mockApi({
        ...off([makeItem({ id: 5, title: 'Make the bed', routine: 'morning' })]),
        'PATCH /api/items/5': ({ body }) => ({ body: makeItem(body as object) }),
    });

    renderApp('/day/2027-01-04');
    await userEvent.click(
        await within(await region('Personal')).findByRole('button', { name: 'Edit Make the bed' }),
    );
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.queryByLabelText('Routine')).not.toBeInTheDocument();
    await userEvent.type(dialog.getByDisplayValue('Make the bed'), ' well');
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
        expect(calls.find((call) => call.method === 'PATCH')?.body).not.toMatchObject({
            routine: null,
        }),
    );
});

it('reports on habits alone, as a line to begin with', async () => {
    // A view that is no longer offered.
    window.localStorage.setItem('planner.reports.routines.view', 'bars');
    mockApi({
        ...off(),
        'GET /api/reports/routines': {
            body: {
                habits: [
                    { ...habit(1, 'Read', 'evening'), active_from: today, done: [today] },
                    { ...habit(2, 'Floss', 'morning'), active_from: today, done: [] },
                ],
            },
        },
    });

    renderApp('/reports');
    const view = within(await screen.findByRole('group', { name: 'View' }));

    expect(view.getByRole('button', { name: 'Line' })).toHaveAttribute('aria-pressed', 'true');
    expect(view.queryByRole('button', { name: 'Bars' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Habits', current: 'page' })).toBeInTheDocument();

    const show = within(screen.getByLabelText('Show'));
    expect(show.getAllByRole('option').map((option) => option.textContent)).toEqual([
        'All habits',
        'Read',
        'Floss',
    ]);
});

it('plans the day with every habit in one step', async () => {
    mockApi(off());

    renderApp(`/plan/${today}?step=Habits`);
    const list = within(await region('Habits'));

    expect(await list.findAllByRole('checkbox')).toHaveLength(2);
    expect(screen.queryByRole('region', { name: 'Later today' })).not.toBeInTheDocument();
});

it('turns routines on from Settings', async () => {
    let current = { ...session, user: { ...session.user, routines_enabled: false } };
    const { calls } = mockApi({
        ...off(),
        'GET /api/me': () => ({ body: current }),
        'PATCH /api/me': ({ body }) => {
            current = { ...current, user: { ...current.user, ...(body as object) } };

            return { body: current };
        },
    });

    renderApp('/settings');
    const box = within(await region('Advanced')).getByRole('checkbox', { name: 'Use routines' });
    expect(box).not.toBeChecked();
    await userEvent.click(box);

    await waitFor(() =>
        expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
            routines_enabled: true,
        }),
    );
    await waitFor(() =>
        expect(screen.getAllByRole('link', { name: 'Routines' }).length).toBeGreaterThan(0),
    );
});

it('gives a habit any color, kept out of reach of themes and palettes', async () => {
    const { calls } = mockApi({
        ...off(),
        'GET /api/habits': { body: [habit(1, 'Read', 'evening', { color: '#d64545' })] },
        'PATCH /api/habits/1': { body: {} },
    });

    renderApp('/routines');
    const row = (await within(await region('Your habits')).findByText('Read')).closest('li')!;

    // Palettes recolor `--cat`; a habit doesn't set it.
    expect(row).toHaveClass('cat', 'is-habit');
    expect(row.style.getPropertyValue('--habit')).toBe('#d64545');
    expect(row.style.getPropertyValue('--cat')).toBe('');

    await userEvent.click(screen.getByRole('button', { name: 'Edit Read' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('radio', { name: 'Red' })).toBeChecked();
    fireEvent.change(dialog.getByLabelText('Any color'), { target: { value: '#123456' } });
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
        expect(calls.find((call) => call.method === 'PATCH')?.body).toMatchObject({
            color: '#123456',
        }),
    );
});

it('keeps a habit’s color when it is renamed', async () => {
    const { calls } = mockApi({ ...off(), 'PATCH /api/habits/2': { body: {} } });

    renderApp('/routines');
    const list = within(await region('Your habits'));
    const row = (await list.findByText('Floss')).closest('li')!;
    const before = row.style.getPropertyValue('--habit');

    await userEvent.click(list.getByRole('button', { name: 'Edit Floss' }));
    const title = screen.getByLabelText('Habit');
    await userEvent.clear(title);
    await userEvent.type(title, 'Take vitamins');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
        expect(calls.find((call) => call.method === 'PATCH')?.body).toMatchObject({
            title: 'Take vitamins',
            color: before,
        }),
    );
});
