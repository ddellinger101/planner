import { CalendarClock, Cake, CircleAlert, SquareCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import {
    eventMinutes,
    eventsFor,
    eventsOn,
    eventTimeLabel,
    localParts,
    useEvents,
} from '@/api/events';
import { useItems } from '@/api/items';
import { useNotifications } from '@/api/notifications';
import { useImportantDates } from '@/api/planning';
import { useReminders, useSaveReminder, type Reminder, type ReminderInput } from '@/api/reminders';
import { useNowMinutes } from '@/components/day/Timeline';
import { useSession } from '@/context/SessionContext';
import type { Period } from '@/lib/period';
import { formatTime } from '@/lib/periodLabels';
import { useToday } from '@/lib/useCurrentPeriod';
import StepIntro from './StepIntro';

const LEADS = [0, 5, 10, 15, 30, 60, 120];

const leadName = (minutes: number) =>
    minutes === 0
        ? 'When it starts'
        : minutes < 60
          ? `${minutes} minutes before`
          : minutes === 60
            ? '1 hour before'
            : `${minutes / 60} hours before`;

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

type Entry = {
    key: string;
    kind: 'task' | 'event';
    id: number;
    title: string;
    detail: string;
    /** When it starts, or null for something with no time of its own. */
    start: number | null;
};

/** Everything on the day, in order, each with the moment to be told about it. */
export default function DayReminders({ period }: { period: Period }) {
    const date = period.key;
    const { user } = useSession();
    const isToday = date === useToday();
    const now = useNowMinutes(user.timezone, isToday);
    const items = useItems({ periodKey: date, person: user.id });
    const events = useEvents(date, date);
    const dates = useImportantDates(date, date);
    const notifications = useNotifications();
    const reminders = useReminders(date);
    const save = useSaveReminder(date);

    const entries: Entry[] = [
        ...(items.data ?? [])
            .filter((item) => item.status === 'open')
            .map((item) => ({
                key: `task-${item.id}`,
                kind: 'task' as const,
                id: item.id,
                title: item.title,
                detail: item.due_time ? formatTime(item.due_time) : 'Any time',
                start: item.due_time ? toMinutes(item.due_time) : null,
            })),
        ...eventsOn(eventsFor(events.data ?? [], null), date, user.timezone).map((event) => {
            const minutes = eventMinutes(event, date, user.timezone);
            // One that began on an earlier day has no start today to count back from.
            const startsHere =
                minutes !== null && localParts(event.starts_at!, user.timezone).date === date;

            return {
                key: `event-${event.id}`,
                kind: 'event' as const,
                id: event.id,
                title: event.title,
                detail: eventTimeLabel(event, date, user.timezone),
                start: startsHere ? minutes.start : null,
            };
        }),
    ].sort((a, b) => (a.start ?? 1440) - (b.start ?? 1440));

    const status = notifications.data;

    return (
        <>
            <StepIntro title="Set your reminders">
                Here’s everything on the day. Choose when to be reminded of each.
            </StepIntro>
            {status && status.devices === 0 && (
                <p className="planner-card plan-notice">
                    <CircleAlert aria-hidden="true" size={18} />
                    <span>
                        Notifications aren’t on for any of your devices, so reminders won’t be sent.{' '}
                        <Link to="/settings">Turn them on in Settings</Link>
                    </span>
                </p>
            )}
            {(dates.data ?? []).map((entry) => (
                <p key={entry.id} className="fw-bold d-flex gap-2 align-items-center mb-2">
                    <Cake aria-hidden="true" size={18} /> {entry.title}
                </p>
            ))}
            {(items.isError || events.isError || reminders.isError) && (
                <p role="alert" style={{ color: 'var(--danger)' }}>
                    Some of the day didn’t load. Check your connection and try again.
                </p>
            )}
            {save.isError && (
                <p role="alert" style={{ color: 'var(--danger)' }}>
                    That reminder didn’t save. Please try again.
                </p>
            )}
            {items.isSuccess && events.isSuccess && entries.length === 0 && (
                <p className="text-soft">Nothing on the day to be reminded of.</p>
            )}
            <ul className="review-list plan-reminders" aria-label="Today’s tasks and events">
                {entries.map((entry) => {
                    const Icon = entry.kind === 'task' ? SquareCheck : CalendarClock;
                    const chosen = reminders.data?.find((reminder) =>
                        entry.kind === 'task'
                            ? reminder.item_id === entry.id
                            : reminder.event_id === entry.id,
                    );

                    return (
                        <li key={entry.key}>
                            <span className="review-title">
                                <Icon aria-hidden="true" size={18} />
                                <span>
                                    {entry.title}
                                    <span className="text-soft small d-block">{entry.detail}</span>
                                </span>
                            </span>
                            {entry.start !== null && now !== null && entry.start < now ? (
                                <span className="text-soft small">Already started</span>
                            ) : (
                                reminders.isSuccess && (
                                    <Choice
                                        entry={entry}
                                        chosen={chosen}
                                        fallback={
                                            entry.kind === 'event' || !status?.preferences.tasks
                                                ? null
                                                : status.preferences.task_lead_minutes
                                        }
                                        onSave={(input) =>
                                            save.mutate({
                                                ...(entry.kind === 'task'
                                                    ? { item_id: entry.id }
                                                    : { event_id: entry.id }),
                                                ...input,
                                            })
                                        }
                                    />
                                )
                            )}
                        </li>
                    );
                })}
            </ul>
        </>
    );
}

type ChoiceProps = {
    entry: Entry;
    chosen?: Reminder;
    /** The lead time used when nothing is chosen, or null for no reminder. */
    fallback: number | null;
    onSave: (input: Pick<ReminderInput, 'mode' | 'minutes' | 'time'>) => void;
};

function Choice({ entry, chosen, fallback, onSave }: ChoiceProps): ReactNode {
    // With no time of its own, the reminder is simply a time of day.
    if (entry.start === null) {
        const time = chosen?.mode === 'at' ? chosen.time! : '';

        return (
            <input
                key={time}
                type="time"
                className="field-input reminder-time"
                aria-label={`Remind me of ${entry.title} at`}
                defaultValue={time}
                onBlur={(event) => {
                    const next = event.currentTarget.value;

                    if (next !== time) {
                        onSave(next ? { mode: 'at', time: next } : { mode: 'default' });
                    }
                }}
            />
        );
    }

    const value =
        chosen?.mode === 'before'
            ? String(chosen.minutes)
            : chosen?.mode === 'off'
              ? 'off'
              : fallback === null
                ? 'off'
                : 'default';

    return (
        <select
            className="field-input reminder-time"
            aria-label={`Remind me of ${entry.title}`}
            value={value}
            onChange={({ target }) =>
                onSave(
                    target.value === 'default' || target.value === 'off'
                        ? { mode: target.value }
                        : { mode: 'before', minutes: Number(target.value) },
                )
            }
        >
            {fallback !== null && (
                <option value="default">{`Usual: ${leadName(fallback).toLowerCase()}`}</option>
            )}
            <option value="off">No reminder</option>
            {LEADS.map((minutes) => (
                <option key={minutes} value={minutes}>
                    {leadName(minutes)}
                </option>
            ))}
        </select>
    );
}
