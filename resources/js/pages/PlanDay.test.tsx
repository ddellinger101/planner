import { createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeItem, mockApi, notificationsOff, renderApp, signedIn } from '@/test/helpers';

const DAY = '2027-01-04'; // a Monday

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-04T07:00:00-05:00'));
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    window.localStorage.clear();
});

const steps = async () =>
    within(await screen.findByRole('list', { name: 'Planning steps' }))
        .getAllByRole('button')
        .map((button) => button.textContent?.replace(/^\d/, ''));

const habit = (id: number, title: string, routine: string) => ({
    id,
    user_id: 1,
    title,
    category_id: 1,
    icon: null,
    color: null,
    routine,
    target_per_week: 7,
    active_from: '2027-01-01',
    active_to: null,
    checks: [],
});

const routine = {
    id: 3,
    name: 'Push',
    type: 'push',
    weekdays: [1],
    slots: [],
};

describe('planning a day', () => {
    it('starts from the Day view and checks in first', async () => {
        mockApi(signedIn());

        renderApp(`/day/${DAY}`);
        await userEvent.click(await screen.findByRole('link', { name: 'Plan My Day' }));

        expect(await steps()).toEqual([
            'Check in',
            'Morning',
            'Workout',
            'Gather',
            'Organize',
            'Reminders',
            'Done',
        ]);
        const journal = within(screen.getByRole('region', { name: 'Journal' }));
        for (const name of ['I’m grateful for', 'Affirmation', 'Meditation', 'Weight']) {
            expect(journal.getByText(name)).toBeInTheDocument();
        }
    });

    it('leaves checking in and habits out of a day to come, and has no button once it is over', async () => {
        mockApi(signedIn());

        const { unmount } = renderApp('/plan/2027-01-05');
        expect((await steps())[0]).toBe('Workout');
        unmount();

        renderApp('/day/2027-01-03');
        await screen.findByRole('region', { name: 'Schedule' });
        expect(screen.queryByRole('link', { name: 'Plan My Day' })).not.toBeInTheDocument();
    });

    it('puts morning habits ahead of the rest', async () => {
        const { calls } = mockApi({
            ...signedIn(),
            'GET /api/habits': {
                body: [habit(1, 'Read', 'evening'), habit(2, 'Stretch', 'morning')],
            },
            [`PUT /api/habits/2/checks/${DAY}`]: { body: {} },
        });

        renderApp(`/plan/${DAY}?step=Morning`);
        const morning = within(await screen.findByRole('region', { name: 'Morning habits' }));
        await userEvent.click(await morning.findByRole('checkbox', { name: 'Stretch' }));

        expect(morning.queryByRole('checkbox', { name: 'Read' })).not.toBeInTheDocument();
        expect(
            within(screen.getByRole('region', { name: 'Later today' })).getByRole('checkbox'),
        ).toHaveAccessibleName('Read');
        await waitFor(() =>
            expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({ done: true }),
        );
    });

    it('puts the day’s workout on the schedule', async () => {
        const { calls } = mockApi({
            ...signedIn(),
            'GET /api/workout-routines': {
                body: [{ ...routine, id: 4, name: 'Legs', weekdays: [3] }, routine],
            },
            'POST /api/items': ({ body }) => ({ status: 201, body: makeItem(body as object) }),
        });

        renderApp(`/plan/${DAY}?step=Workout`);
        const today = within(await screen.findByRole('region', { name: 'Today’s workout' }));
        expect(today.queryByText('Legs')).not.toBeInTheDocument();

        fireEvent.change(today.getByLabelText('Time for Push'), { target: { value: '17:30' } });
        const add = today.getByRole('button', { name: 'Add Push to the day' });
        await waitFor(() => expect(add).toBeEnabled());
        await userEvent.click(add);

        await waitFor(() =>
            expect(calls.find((call) => call.method === 'POST')?.body).toMatchObject({
                title: 'Workout: Push',
                period_key: DAY,
                due_time: '17:30',
                workout_routine_id: 3,
                assignee_user_id: 1,
            }),
        );
    });

    it('brings in this week’s goals as tasks', async () => {
        const { calls } = mockApi({
            ...signedIn(),
            'GET /api/items': ({ url }) => ({
                body:
                    url.searchParams.get('period_key') === '2027-W01'
                        ? [
                              makeItem({
                                  id: 8,
                                  title: 'Paint the hall',
                                  scope: 'week',
                                  period_key: '2027-W01',
                                  assignee_user_id: null,
                              }),
                          ]
                        : [],
            }),
            'POST /api/items': ({ body }) => ({ status: 201, body: makeItem(body as object) }),
        });

        renderApp(`/plan/${DAY}?step=Gather`);
        const add = await screen.findByRole('button', { name: 'Add Paint the hall to the day' });
        await waitFor(() => expect(add).toBeEnabled());
        await userEvent.click(add);

        await waitFor(() =>
            expect(calls.find((call) => call.method === 'POST')?.body).toMatchObject({
                parent_item_id: 8,
                scope: 'day',
                period_key: DAY,
                assignee_user_id: 1,
            }),
        );
    });

    it('sets reminders for tasks and events, in the day’s order', async () => {
        const { calls } = mockApi({
            ...signedIn([
                makeItem({ id: 1, title: 'Call the bank', due_time: '15:30' }),
                makeItem({ id: 2, title: 'Laundry' }),
                makeItem({ id: 3, title: 'Early run', due_time: '05:00' }),
            ]),
            'GET /api/events': {
                body: [
                    {
                        id: 9,
                        google_event_id: null,
                        title: 'Dentist',
                        location: null,
                        description: null,
                        all_day: false,
                        starts_at: '2027-01-04T15:00:00Z',
                        ends_at: '2027-01-04T16:00:00Z',
                        starts_on: null,
                        ends_on: null,
                        owner_user_id: 1,
                        editable: true,
                        repeats: false,
                        color: null,
                        calendar_name: null,
                        html_link: null,
                    },
                ],
            },
            'GET /api/notifications': { body: { ...notificationsOff, devices: 1 } },
            'PUT /api/reminders': { body: null },
        });

        renderApp(`/plan/${DAY}?step=Reminders`);
        const dentist = await screen.findByLabelText('Remind me of Dentist');
        const rows = within(
            screen.getByRole('list', { name: 'Today’s tasks and events' }),
        ).getAllByRole('listitem');

        expect(rows.map((row) => row.querySelector('.review-title')!.textContent)).toEqual([
            'Early run5:00 AM',
            expect.stringContaining('Dentist'),
            'Call the bank3:30 PM',
            'LaundryAny time',
        ]);
        expect(rows[0]).toHaveTextContent('Already started');
        expect(dentist).toHaveDisplayValue('No reminder');
        expect(screen.getByLabelText('Remind me of Call the bank')).toHaveDisplayValue(
            'Usual: 10 minutes before',
        );
        expect(screen.queryByText(/Notifications aren’t on/)).not.toBeInTheDocument();

        await userEvent.selectOptions(dentist, '30');
        const laundry = screen.getByLabelText('Remind me of Laundry at');
        fireEvent.change(laundry, { target: { value: '12:00' } });
        fireEvent.blur(laundry);

        await waitFor(() =>
            expect(calls.filter((call) => call.method === 'PUT').map((call) => call.body)).toEqual([
                { event_id: 9, mode: 'before', minutes: 30, date: DAY },
                { item_id: 2, mode: 'at', time: '12:00', date: DAY },
            ]),
        );
    });
});

describe('the schedule while planning', () => {
    it('lists untimed tasks under Anytime and timed tasks on the hours', async () => {
        mockApi(
            signedIn([
                makeItem({ id: 1, title: 'Stretch' }),
                makeItem({ id: 2, title: 'Dentist', due_time: '15:30', duration_minutes: 60 }),
            ]),
        );

        renderApp(`/plan/${DAY}?step=Organize`);
        const schedule = within(await screen.findByRole('region', { name: 'Schedule' }));

        expect(await schedule.findByRole('checkbox', { name: 'Stretch' })).toBeInTheDocument();
        const timed = within(schedule.getByRole('list', { name: 'Timed tasks and events' }));
        expect(timed.getByRole('checkbox', { name: 'Dentist' })).toBeInTheDocument();
        expect(timed.getByText('3:30 PM')).toBeInTheDocument();
        expect(timed.queryByRole('checkbox', { name: 'Stretch' })).not.toBeInTheDocument();
        // 6 AM to 11 PM by default.
        expect(schedule.getByText('6 AM')).toBeInTheDocument();
        expect(schedule.getByText('10 PM')).toBeInTheDocument();
        expect(schedule.queryByText('5 AM')).not.toBeInTheDocument();
    });

    it('widens the day for a task outside the usual hours', async () => {
        mockApi(signedIn([makeItem({ id: 2, title: 'Early flight', due_time: '04:15' })]));

        renderApp(`/plan/${DAY}?step=Organize`);

        expect(
            await within(await screen.findByRole('region', { name: 'Schedule' })).findByText(
                '4 AM',
            ),
        ).toBeInTheDocument();
    });

    it('gives a task a time when it is dropped on an hour, and clears it on Anytime', async () => {
        let item = makeItem({ id: 9, title: 'Stretch' });
        const { calls } = mockApi({
            ...signedIn(),
            'GET /api/items': () => ({ body: [item] }),
            'PATCH /api/items/9': ({ body }) => {
                item = { ...item, ...(body as object) };
                return { body: item };
            },
        });

        renderApp(`/plan/${DAY}?step=Organize`);
        const schedule = await screen.findByRole('region', { name: 'Schedule' });
        await within(schedule).findByRole('checkbox', { name: 'Stretch' });

        const hours = schedule.querySelector('.timeline-hours')!;
        const dataTransfer = {
            types: ['application/x-planner-item'],
            getData: () => '9',
            dropEffect: 'none',
        };

        // jsdom has no layout, so the hours start at y=0: 104px is two hours past 6 AM.
        const drop = createEvent.drop(hours, { dataTransfer });
        Object.defineProperty(drop, 'clientY', { value: 104 });
        fireEvent(hours, drop);
        await waitFor(() =>
            expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
                due_time: '08:00',
            }),
        );

        await waitFor(() =>
            expect(
                within(
                    within(schedule).getByRole('list', { name: 'Timed tasks and events' }),
                ).getByText('8:00 AM'),
            ).toBeInTheDocument(),
        );

        fireEvent.drop(schedule.querySelector('.timeline-anytime')!, { dataTransfer });
        await waitFor(() =>
            expect(calls.filter((call) => call.method === 'PATCH').at(-1)?.body).toEqual({
                due_time: null,
                duration_minutes: null,
            }),
        );
    });
});
