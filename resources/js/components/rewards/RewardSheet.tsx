import { useRoutines } from '@/lib/useRoutines';
import { useQuery } from '@tanstack/react-query';
import { Star, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useItems, useItemsIn, type Item } from '@/api/items';
import { useItemsBetween } from '@/api/planning';
import { useDeleteReward, useSaveReward, type Reward } from '@/api/rewards';
import { fetchCategories } from '@/api/session';
import { useSession } from '@/context/SessionContext';
import { childPeriods, parsePeriod, periodFromDate, type Period } from '@/lib/period';
import { periodShortName } from '@/lib/periodLabels';
import { useToday } from '@/lib/useCurrentPeriod';

export type RewardTarget =
    /** `big3Of` starts with that period's starred goals chosen, due at its end. */
    { kind: 'create'; big3Of?: Period } | { kind: 'edit'; reward: Reward };

const SOURCES = [
    { key: 'week-goals', label: 'Week’s goals' },
    { key: 'week-tasks', label: 'Week’s tasks' },
    { key: 'today', label: 'Today' },
    { key: 'month-goals', label: 'Month’s goals' },
    { key: 'quarter-goals', label: 'Quarterly goals' },
    { key: 'year-goals', label: 'Year’s goals' },
] as const;

type SourceKey = (typeof SOURCES)[number]['key'] | 'big3-period';

/** The list that holds an item: where editing its reward starts. */
const sourceOf = (item?: Item): SourceKey =>
    item?.scope === 'month' || item?.scope === 'quarter' || item?.scope === 'year'
        ? `${item.scope}-goals`
        : 'week-goals';

/** The date a UTC deadline falls on for someone in the given timezone. */
const deadlineDate = (deadline: string, timeZone: string) =>
    new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date(deadline));

/** Create a reward, or change or delete one: what it is, for which tasks and by when. */
export default function RewardSheet({
    target,
    onClose,
}: {
    target: RewardTarget;
    onClose: () => void;
}) {
    const { inRoutine } = useRoutines();
    const { user, household } = useSession();
    const today = useToday();
    const week = periodFromDate('week', today);
    const month = periodFromDate('month', today);
    const year = periodFromDate('year', today);
    const reward = target.kind === 'edit' ? target.reward : null;
    const save = useSaveReward();
    const remove = useDeleteReward();
    const titleInput = useRef<HTMLInputElement>(null);
    const categories = useQuery({ queryKey: ['categories'], queryFn: fetchCategories });

    const weekGoals = useItems({ periodKey: week.key, person: null });
    const weekTasks = useItemsBetween(week.start, week.end, null);
    const todayTasks = useItems({ periodKey: today, person: null });
    const monthGoals = useItems({ periodKey: month.key, person: null });
    // This quarter and the rest of the year's, since goals are planned into all of them.
    const quarterGoals = useItemsIn(childPeriods(year).filter((quarter) => quarter.end >= today));
    const yearGoals = useItems({ periodKey: year.key, person: null });
    // A plan is usually for a later period, which none of the lists below reach.
    const big3Of = target.kind === 'create' ? target.big3Of : undefined;
    const big3Goals = useItems({ periodKey: (big3Of ?? week).key, person: null });
    const planned = big3Of && big3Of.key !== week.key ? big3Of : undefined;

    const [title, setTitle] = useState(reward?.title ?? '');
    const [description, setDescription] = useState(reward?.description ?? '');
    // null until one is picked: it then follows what is chosen, below.
    const [pickedDeadline, setDeadline] = useState(
        reward?.deadline ? deadlineDate(reward.deadline, user.timezone) : null,
    );
    const [beneficiary, setBeneficiary] = useState<number | null>(
        reward?.beneficiary_user_id ?? null,
    );
    const [source, setSource] = useState<SourceKey>(
        planned ? 'big3-period' : sourceOf(reward?.items.find((item) => item.status === 'open')),
    );
    const [search, setSearch] = useState('');
    // Chosen tasks by id, kept across the lists so switching list loses nothing.
    const [chosen, setChosen] = useState<Map<number, Item> | null>(
        reward ? new Map(reward.items.map((item) => [item.id, item])) : null,
    );

    const isStarred = (item: Item) => item.starred && item.status === 'open';
    const big3 = (big3Goals.data ?? []).filter(isStarred);
    const starred = planned
        ? big3
        : [...(weekGoals.data ?? []), ...(weekTasks.data ?? [])].filter(isStarred);
    // "Create a reward for the Big 3" starts with them chosen, once they have loaded.
    const selected = chosen ?? new Map((big3Of ? big3 : []).map((item) => [item.id, item]));

    // Long enough for the longest goal chosen: a yearly one has until December 31.
    const deadline =
        pickedDeadline ??
        [...selected.values()]
            .map((item) => parsePeriod(item.period_key)?.end ?? '')
            .reduce((latest, end) => (end > latest ? end : latest), (big3Of ?? week).end);

    const lists: Record<SourceKey, Item[] | undefined> = {
        'big3-period': big3Goals.data,
        'week-goals': weekGoals.data,
        'week-tasks': weekTasks.data,
        today: todayTasks.data,
        'month-goals': monthGoals.data,
        'quarter-goals': quarterGoals,
        'year-goals': yearGoals.data,
    };
    const needle = search.trim().toLowerCase();
    const options = (lists[source] ?? []).filter(
        (item) =>
            // Open tasks, plus anything already chosen so it can be un-chosen.
            (item.status === 'open' || selected.has(item.id)) &&
            !inRoutine(item) &&
            (needle === '' || item.title.toLowerCase().includes(needle)),
    );

    const toggle = (item: Item) => {
        const next = new Map(selected);

        if (!next.delete(item.id)) {
            next.set(item.id, item);
        }

        setChosen(next);
    };

    // Without tasks it is saved to be assigned later, with no deadline until then.
    const assigned = selected.size > 0;
    const busy = save.isPending || remove.isPending;
    // The Big 3 being chosen for it must have loaded, or it would save without them.
    const waiting = big3Of !== undefined && chosen === null && big3Goals.isPending;
    const canSave = title.trim() !== '' && (!assigned || deadline !== '') && !waiting && !busy;
    const colorOf = (item: Item) =>
        categories.data?.find((category) => category.id === item.category_id)?.color;

    useEffect(() => {
        titleInput.current?.focus();

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };

        document.addEventListener('keydown', onKeyDown);

        return () => document.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    const submit = (event: FormEvent) => {
        event.preventDefault();

        if (canSave) {
            save.mutate(
                {
                    id: reward?.id,
                    title: title.trim(),
                    description: description.trim() || null,
                    deadline: assigned ? deadline : null,
                    beneficiary_user_id: beneficiary,
                    item_ids: [...selected.keys()],
                },
                { onSuccess: onClose },
            );
        }
    };

    return (
        <div
            className="sheet-backdrop"
            onMouseDown={(event) => event.target === event.currentTarget && onClose()}
        >
            <form
                className="sheet is-wide"
                role="dialog"
                aria-modal="true"
                aria-labelledby="reward-sheet-title"
                onSubmit={submit}
            >
                <div className="d-flex align-items-center justify-content-between mb-2">
                    <h2 id="reward-sheet-title" className="font-display h3 mb-0">
                        {reward ? 'Edit reward' : 'New reward'}
                    </h2>
                    <button
                        type="button"
                        className="icon-button"
                        aria-label="Close"
                        onClick={onClose}
                    >
                        <X aria-hidden="true" />
                    </button>
                </div>

                <label className="field-label" htmlFor="reward-title">
                    The reward
                </label>
                <input
                    ref={titleInput}
                    id="reward-title"
                    className="field-input mb-3"
                    type="text"
                    value={title}
                    maxLength={255}
                    autoComplete="off"
                    placeholder="Movie night, new strings, a lazy Sunday…"
                    onChange={(event) => setTitle(event.target.value)}
                />

                <label className="field-label" htmlFor="reward-description">
                    Details (optional)
                </label>
                <textarea
                    id="reward-description"
                    className="field-input mb-3"
                    rows={2}
                    value={description}
                    maxLength={5000}
                    onChange={(event) => setDescription(event.target.value)}
                />

                {household.members.length > 1 && (
                    <div className="mb-3">
                        <label className="field-label" htmlFor="reward-for">
                            Who it’s for
                        </label>
                        <select
                            id="reward-for"
                            className="field-input"
                            value={beneficiary ?? ''}
                            onChange={(event) =>
                                setBeneficiary(
                                    event.target.value ? Number(event.target.value) : null,
                                )
                            }
                        >
                            <option value="">Both of us</option>
                            {household.members.map((member) => (
                                <option key={member.id} value={member.id}>
                                    {member.name}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                <span className="field-label" id="reward-tasks">
                    Tasks to finish ({selected.size} chosen)
                </span>
                <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
                    <div className="segmented is-wrapping" role="group" aria-label="Choose from">
                        {[
                            ...(planned
                                ? [
                                      {
                                          key: 'big3-period' as const,
                                          label: periodShortName(planned),
                                      },
                                  ]
                                : []),
                            ...SOURCES,
                        ].map(({ key, label }) => (
                            <button
                                key={key}
                                type="button"
                                aria-pressed={source === key}
                                onClick={() => setSource(key)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        className="button-plain is-small"
                        disabled={starred.length === 0}
                        onClick={() => {
                            const next = new Map(selected);
                            starred.forEach((item) => next.set(item.id, item));
                            setChosen(next);
                        }}
                    >
                        <Star aria-hidden="true" size={14} /> All starred{' '}
                        {planned ? `in ${periodShortName(planned)}` : 'this week'}
                    </button>
                </div>
                <input
                    type="search"
                    className="field-input mb-2"
                    aria-label="Search tasks"
                    placeholder="Search…"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                />
                {options.length === 0 ? (
                    <p className="text-soft small">
                        Nothing open here{needle ? ' matches that' : ''}.
                    </p>
                ) : (
                    <ul className="picker-list mb-3" aria-labelledby="reward-tasks">
                        {options.map((item) => (
                            <li
                                key={item.id}
                                className="cat"
                                style={{ '--cat': colorOf(item) } as CSSProperties}
                            >
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={selected.has(item.id)}
                                        onChange={() => toggle(item)}
                                    />
                                    <span className="month-day-dot is-done" aria-hidden="true" />
                                    {item.title}
                                    {source === 'quarter-goals' && (
                                        <span className="text-soft small ms-auto">
                                            {periodShortName(parsePeriod(item.period_key)!)}
                                        </span>
                                    )}
                                </label>
                            </li>
                        ))}
                    </ul>
                )}

                {assigned ? (
                    <div className="mb-3">
                        <label className="field-label" htmlFor="reward-deadline">
                            Earn it by the end of
                        </label>
                        <input
                            id="reward-deadline"
                            className="field-input"
                            type="date"
                            value={deadline}
                            onChange={(event) => setDeadline(event.target.value)}
                        />
                    </div>
                ) : (
                    <p className="text-soft small">
                        No tasks yet? Save it now and assign it whenever you’re ready.
                    </p>
                )}

                {(save.isError || remove.isError) && (
                    <p className="small" role="alert" style={{ color: 'var(--danger)' }}>
                        That didn’t save. Please try again.
                    </p>
                )}

                <div className="d-flex align-items-center gap-2">
                    {reward && (
                        <button
                            type="button"
                            className="icon-button task-delete-always"
                            aria-label="Delete this reward"
                            disabled={busy}
                            onClick={() => remove.mutate(reward.id, { onSuccess: onClose })}
                        >
                            <Trash2 aria-hidden="true" size={20} />
                        </button>
                    )}
                    <button type="button" className="button-plain ms-auto" onClick={onClose}>
                        Cancel
                    </button>
                    <button type="submit" className="button-ink" disabled={!canSave}>
                        {reward ? 'Save' : 'Create reward'}
                    </button>
                </div>
            </form>
        </div>
    );
}
