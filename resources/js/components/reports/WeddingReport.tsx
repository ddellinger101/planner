import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    CircleAlert,
    CircleCheck,
    Gem,
    Hourglass,
    PartyPopper,
    Sparkles,
    type LucideIcon,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import type { Item, ItemChanges } from '@/api/items';
import { useUpdateItem } from '@/api/items';
import { useWeddingReport, WEDDING_REPORT_KEY, type WeddingReport as Report } from '@/api/reports';
import { fetchCategories } from '@/api/session';
import EmptyState from '@/components/EmptyState';
import TaskRow from '@/components/TaskRow';
import { useItemEditor } from '@/context/ItemEditorContext';
import { useToday } from '@/lib/useCurrentPeriod';
import {
    checklist,
    cheer,
    daysUntil,
    dueOf,
    isLate,
    milestones,
    months,
    pace,
    type Pace,
} from '@/lib/wedding';
import { Stat } from './controls';

const STATUS: Record<Pace['state'], { icon: LucideIcon; label: (pace: Pace) => string }> = {
    complete: { icon: PartyPopper, label: () => 'All done' },
    behind: { icon: CircleAlert, label: ({ late }) => `${late} behind` },
    ahead: { icon: Sparkles, label: ({ ahead }) => `${ahead} ahead` },
    'on-track': { icon: CircleCheck, label: () => 'On track' },
};

const longDate = (ymd: string) => {
    const [year, month, day] = ymd.split('-').map(Number);

    return new Date(year, month - 1, day).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
    });
};

const shortDate = (ymd: string) => {
    const [year, month, day] = ymd.split('-').map(Number);

    return new Date(year, month - 1, day).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
    });
};

/** "Q4 2026" for a quarter, "2027" for a year. */
const shortPeriod = (key: string) => key.split('-').reverse().join(' ');

const monthName = (key: string, style: 'short' | 'long') => {
    const [year, month] = key.split('-').map(Number);

    return new Date(year, month - 1, 1).toLocaleDateString('en-US', { month: style });
};

/**
 * The wedding at a glance: how much of the checklist is done, whether it's
 * keeping pace with its dates, month by month, and what to do next. The only
 * shared report: the wedding belongs to both people.
 */
export default function WeddingReport() {
    const today = useToday();
    const report = useWeddingReport();
    const categories = useQuery({ queryKey: ['categories'], queryFn: fetchCategories }).data;
    const queryClient = useQueryClient();
    const updateItem = useUpdateItem();
    const { editItem } = useItemEditor();

    if (report.isError) {
        return (
            <EmptyState icon={CircleAlert} title="This report didn’t load">
                Check your connection and try again.
            </EmptyState>
        );
    }

    if (!report.data) {
        return <p className="text-soft">Loading…</p>;
    }

    const tasks = checklist(report.data.items);

    if (tasks.length === 0) {
        return (
            <EmptyState icon={Gem} title="No wedding tasks yet">
                Add goals in the Wedding box on any Month page, and this fills in.
            </EmptyState>
        );
    }

    const color =
        categories?.find((category) => category.id === report.data.category_id)?.color ?? '#c2409f';
    const state = pace(tasks, today);
    const columns = months(tasks, today);
    const steps = milestones(report.data.items, tasks);
    const daysLeft = report.data.date ? daysUntil(report.data.date, today) : null;
    const late = tasks.filter((task) => isLate(task, today));
    const upcoming = tasks.filter((task) => task.status !== 'done' && !isLate(task, today));
    const thisMonth = columns.find((column) => column.isCurrent);
    const weddingMonth = report.data.date?.slice(0, 7);

    // The checkbox answers at once; the server and every other list catch up after.
    const change = (item: Item, changes: ItemChanges) => {
        queryClient.setQueryData<Report>(
            WEDDING_REPORT_KEY,
            (current) =>
                current && {
                    ...current,
                    items: current.items.map((one) =>
                        one.id === item.id ? { ...one, ...changes } : one,
                    ),
                },
        );
        updateItem.mutate({ id: item.id, changes });
    };

    const row = (item: Item) => (
        <TaskRow
            key={item.id}
            item={item}
            onChange={(changes) => change(item, changes)}
            onEdit={() => editItem(item)}
        />
    );

    return (
        <div className="cat wedding-report" style={{ '--cat': color } as CSSProperties}>
            <section className="planner-card wedding-hero" aria-label="Wedding progress">
                <ProgressRing done={state.done} total={state.total} />
                <div className="wedding-hero-text">
                    <p className="wedding-eyebrow">
                        <Gem aria-hidden="true" size={16} />
                        {report.data.title ?? 'Our wedding'}
                    </p>
                    <h2 className="font-display wedding-countdown">
                        {daysLeft === null
                            ? `${state.done} of ${state.total} done`
                            : daysLeft > 1
                              ? `${daysLeft} days to go`
                              : daysLeft === 1
                                ? 'Tomorrow!'
                                : daysLeft === 0
                                  ? 'Today’s the day!'
                                  : 'Married!'}
                    </h2>
                    {report.data.date && (
                        <p className="wedding-date">{longDate(report.data.date)}</p>
                    )}
                    <p className="wedding-cheer">{cheer(state, daysLeft)}</p>
                </div>
                <PaceBar pace={state} />
            </section>

            <div className="stat-tiles mt-3">
                <Stat
                    label="Done"
                    value={`${state.done} of ${state.total}`}
                    note={`${state.total - state.done} to go`}
                />
                <Stat
                    label="This month"
                    value={thisMonth ? `${thisMonth.done} of ${thisMonth.tasks.length}` : '—'}
                    note={thisMonth ? monthName(thisMonth.key, 'long') : 'nothing scheduled'}
                />
                <Stat
                    label="Past their date"
                    value={String(state.late)}
                    note={state.late ? 'catch these up first' : 'nothing overdue'}
                />
                <Stat
                    label="Next deadline"
                    value={upcoming[0] ? shortDate(dueOf(upcoming[0])) : '—'}
                    note={upcoming[0]?.title}
                />
            </div>

            <section className="planner-card p-3 mt-3" aria-labelledby="wedding-months">
                <h2 id="wedding-months" className="font-display h4">
                    Month by month
                </h2>
                <ol
                    className="wedding-months"
                    style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
                >
                    {columns.map((column) => {
                        const total = column.tasks.length;
                        const summary = `${monthName(column.key, 'long')}: ${column.done} of ${total} done${column.late ? `, ${column.late} past their date` : ''}`;

                        return (
                            <li
                                key={column.key}
                                className={[
                                    'wedding-month',
                                    column.isCurrent && 'is-current',
                                    column.isPast && 'is-past',
                                    total > 0 && column.done === total && 'is-complete',
                                ]
                                    .filter(Boolean)
                                    .join(' ')}
                                title={summary}
                            >
                                <span className="visually-hidden">{summary}</span>
                                <span className="wedding-month-count" aria-hidden="true">
                                    {column.late > 0 && <CircleAlert size={12} />}
                                    {total ? `${column.done}/${total}` : '–'}
                                </span>
                                <span className="wedding-stack" aria-hidden="true">
                                    {/* Done ones settle to the bottom, so a month fills up like a jar. */}
                                    {[...column.tasks]
                                        .sort(
                                            (a, b) =>
                                                Number(b.status === 'done') -
                                                Number(a.status === 'done'),
                                        )
                                        .map((task) => (
                                            <span
                                                key={task.id}
                                                className={`wedding-block${task.status === 'done' ? ' is-done' : ''}${isLate(task, today) ? ' is-late' : ''}`}
                                            />
                                        ))}
                                </span>
                                <span className="wedding-month-name" aria-hidden="true">
                                    {monthName(column.key, 'short')}
                                    {column.key === weddingMonth && <Gem size={13} />}
                                </span>
                            </li>
                        );
                    })}
                </ol>
                <ul className="wedding-legend" aria-hidden="true">
                    <li>
                        <span className="wedding-block is-done" /> Done
                    </li>
                    <li>
                        <span className="wedding-block" /> To do
                    </li>
                    <li>
                        <span className="wedding-block is-late" /> Past its date
                    </li>
                </ul>
            </section>

            <div className="row g-3 mt-0">
                {late.length > 0 && (
                    <div className="col-12 col-lg-6">
                        <section
                            className="planner-card p-3 h-100 wedding-list is-late"
                            aria-labelledby="wedding-late"
                        >
                            <h2 id="wedding-late" className="font-display h4">
                                <CircleAlert aria-hidden="true" size={20} /> Catch up
                            </h2>
                            <ul className="task-list">{late.map(row)}</ul>
                        </section>
                    </div>
                )}
                <div className={`col-12${late.length > 0 ? ' col-lg-6' : ''}`}>
                    <section
                        className="planner-card p-3 h-100 wedding-list"
                        aria-labelledby="wedding-next"
                    >
                        <h2 id="wedding-next" className="font-display h4">
                            <Hourglass aria-hidden="true" size={20} /> Coming up
                        </h2>
                        {upcoming.length === 0 ? (
                            <p className="text-soft mb-0">Everything is done or on its way.</p>
                        ) : (
                            <ul className="task-list">{upcoming.slice(0, 6).map(row)}</ul>
                        )}
                    </section>
                </div>
            </div>

            {steps.length > 0 && (
                <section className="planner-card p-3 mt-3" aria-labelledby="wedding-milestones">
                    <h2 id="wedding-milestones" className="font-display h4">
                        Milestones
                    </h2>
                    <ol className="wedding-milestones">
                        {steps.map(({ goal, done, total }) => {
                            const share = total ? done / total : goal.status === 'done' ? 1 : 0;
                            const finished =
                                goal.status === 'done' || (total > 0 && done === total);

                            return (
                                <li
                                    key={goal.id}
                                    className={`${goal.scope === 'year' ? 'is-year' : ''}${finished ? ' is-complete' : ''}`}
                                >
                                    <span className="wedding-milestone-dot" aria-hidden="true">
                                        {finished && <CircleCheck size={16} />}
                                    </span>
                                    <div className="wedding-milestone-body">
                                        <span className="wedding-milestone-period">
                                            {shortPeriod(goal.period_key)}
                                        </span>
                                        <span className="wedding-milestone-title">
                                            {goal.title}
                                        </span>
                                        <span
                                            className="bar-list-track"
                                            role="img"
                                            aria-label={`${done} of ${total} done`}
                                        >
                                            <span style={{ width: `${share * 100}%` }} />
                                        </span>
                                    </div>
                                    <span className="wedding-milestone-value">
                                        {total ? `${done}/${total}` : ''}
                                    </span>
                                </li>
                            );
                        })}
                    </ol>
                </section>
            )}
        </div>
    );
}

/** The whole checklist as one ring, with the share done in the middle. */
function ProgressRing({ done, total }: { done: number; total: number }) {
    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    const share = total ? done / total : 0;
    const percent = Math.round(share * 100);

    return (
        <div
            className="wedding-ring"
            role="img"
            aria-label={`${percent}% done: ${done} of ${total}`}
        >
            <svg viewBox="0 0 128 128" aria-hidden="true">
                <circle className="wedding-ring-track" cx="64" cy="64" r={radius} />
                {done > 0 && (
                    <circle
                        className="wedding-ring-fill"
                        cx="64"
                        cy="64"
                        r={radius}
                        strokeDasharray={`${share * circumference} ${circumference}`}
                        transform="rotate(-90 64 64)"
                    />
                )}
            </svg>
            <span className="wedding-ring-value" aria-hidden="true">
                <strong>{percent}%</strong>
                <span>done</span>
            </span>
        </div>
    );
}

/** What's done against what should be by now, with a word on how it's going. */
function PaceBar({ pace: state }: { pace: Pace }) {
    const { icon: Icon, label } = STATUS[state.state];
    const at = (count: number) => `${state.total ? (count / state.total) * 100 : 0}%`;

    return (
        <div className="wedding-pace">
            <div className="wedding-pace-head">
                <span className="stat-label">Pace</span>
                <span className={`wedding-status is-${state.state}`}>
                    <Icon aria-hidden="true" size={15} />
                    {label(state)}
                </span>
            </div>
            <div
                className="wedding-pace-track"
                role="img"
                aria-label={`${state.done} done; ${state.expected} were due by today`}
            >
                <span className="wedding-pace-fill" style={{ width: at(state.done) }} />
                {state.expected > 0 && state.state !== 'complete' && (
                    <span className="wedding-pace-mark" style={{ left: at(state.expected) }} />
                )}
            </div>
            <div className="wedding-pace-scale" aria-hidden="true">
                <span>{state.done} done</span>
                {state.expected > 0 && state.state !== 'complete' && (
                    <span className="wedding-pace-due">
                        <span className="wedding-pace-key" /> {state.expected} due by today
                    </span>
                )}
                <span>{state.total} in all</span>
            </div>
        </div>
    );
}
