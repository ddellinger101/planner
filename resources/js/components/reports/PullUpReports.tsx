import { BicepsFlexed, CircleAlert, Target, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
    MAX_PULL_UPS,
    useDeletePullUps,
    useLogPullUps,
    usePullUps,
    type PullUpEntry,
} from '@/api/pullUps';
import { useReportSettings, useSaveReportSettings, type ReportSettings } from '@/api/reports';
import EmptyState from '@/components/EmptyState';
import { bestSet, parsePullUps } from '@/lib/pullUps';
import { bestPullUps, formatDay, rangeStart, RANGES, type Grain } from '@/lib/reports';
import { useRemembered } from '@/lib/useRemembered';
import { useToday } from '@/lib/useCurrentPeriod';
import { TrendChart } from './charts';
import { RangePicker, Segmented, Stat } from './controls';

const GRAINS: { key: Grain; label: string }[] = [
    { key: 'day', label: 'Day' },
    { key: 'week', label: 'Best each week' },
    { key: 'month', label: 'Best each month' },
];

const DATE = { month: 'short', day: 'numeric', year: 'numeric' } as const;

const signed = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)}`;

/** The most pull-ups in one set, over time and against the goal. Personal, like weight. */
export default function PullUpReports() {
    const today = useToday();
    const [range, setRange] = useRemembered(
        'reports.pull-ups.range',
        RANGES.map(({ key }) => key),
        '3M',
    );
    const [grain, setGrain] = useState<Grain>('day');
    const entries = usePullUps();
    const settings = useReportSettings();

    if (entries.isError || settings.isError) {
        return (
            <EmptyState icon={CircleAlert} title="This report didn’t load">
                Check your connection and try again.
            </EmptyState>
        );
    }

    if (!entries.data || !settings.data) {
        return <p className="text-soft">Loading…</p>;
    }

    const { pull_ups_target: target, pull_ups_by: by } = settings.data;
    const from = rangeStart(range, today);
    const shown = entries.data.filter((entry) => !from || entry.date >= from);
    const first = shown[0];
    const latest = entries.data.at(-1);
    // The best ever, whatever range is on screen: it is what the goal is measured by.
    const best = bestSet(entries.data);
    const left = target - (best?.reps ?? 0);

    return (
        <div className="row g-3">
            <div className="col-12 col-xl-8">
                <div className="report-controls">
                    <RangePicker value={range} onChange={setRange} />
                </div>

                <div className="stat-tiles">
                    <Stat
                        label="Best set"
                        value={best ? String(best.reps) : '—'}
                        note={best && formatDay(best.date, DATE)}
                    />
                    <Stat
                        label="Latest"
                        value={latest ? String(latest.reps) : '—'}
                        note={latest && formatDay(latest.date, DATE)}
                    />
                    <Stat
                        label="To goal"
                        value={left > 0 ? String(left) : 'Reached!'}
                        note={`${target} by ${formatDay(by, DATE)}`}
                    />
                </div>

                <section className="planner-card p-3 mt-3" aria-label="Pull-ups over time">
                    <div className="report-controls">
                        <Segmented
                            label="Group by"
                            options={GRAINS}
                            value={grain}
                            onChange={setGrain}
                        />
                    </div>
                    <TrendChart
                        points={first ? bestPullUps(shown, grain, first.date, today) : []}
                        name="Most pull-ups in one set"
                        format={(value) => `${value} pull-up${value === 1 ? '' : 's'}`}
                        target={{ value: target, label: `Goal ${target}` }}
                        whole
                    />
                </section>
            </div>

            <div className="col-12 col-xl-4 d-grid gap-3 align-content-start">
                <LogForm today={today} />
                <GoalForm key={`${target} ${by}`} target={target} by={by} />
            </div>

            <div className="col-12">
                <History entries={shown} />
            </div>
        </div>
    );
}

function LogForm({ today }: { today: string }) {
    const log = useLogPullUps();
    const [date, setDate] = useState(today);
    const [text, setText] = useState('');
    const reps = parsePullUps(text);

    const submit = (event: FormEvent) => {
        event.preventDefault();

        if (reps !== null && date !== '') {
            log.mutate({ date, reps }, { onSuccess: () => setText('') });
        }
    };

    return (
        <form className="planner-card p-3" onSubmit={submit} aria-labelledby="pull-ups-log">
            <h2 id="pull-ups-log" className="font-display h4 routine-heading">
                <BicepsFlexed aria-hidden="true" size={20} />
                Log your pull-ups
            </h2>
            <div className="row g-2">
                <div className="col-6">
                    <label className="field-label" htmlFor="pull-ups-log-date">
                        Day
                    </label>
                    <input
                        id="pull-ups-log-date"
                        className="field-input"
                        type="date"
                        value={date}
                        max={today}
                        onChange={(event) => setDate(event.target.value)}
                    />
                </div>
                <div className="col-6">
                    <label className="field-label" htmlFor="pull-ups-log-reps">
                        In one set
                    </label>
                    <input
                        id="pull-ups-log-reps"
                        className="field-input"
                        type="number"
                        inputMode="numeric"
                        step="1"
                        min="0"
                        max={MAX_PULL_UPS}
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                    />
                </div>
            </div>
            <button
                type="submit"
                className="button-ink mt-3"
                disabled={reps === null || date === '' || log.isPending}
            >
                Log pull-ups
            </button>
            {log.isError && <NotSaved />}
            <p className="text-soft small mt-2 mb-0">
                Logging a day again replaces that day’s number. Only you can see your pull-ups.
            </p>
        </form>
    );
}

function GoalForm({ target, by }: { target: number; by: string }) {
    const save = useSaveReportSettings();
    const [text, setText] = useState(String(target));
    const [date, setDate] = useState(by);
    const reps = parsePullUps(text, 1);
    const unchanged = reps === target && date === by;

    const submit = (event: FormEvent) => {
        event.preventDefault();

        if (reps !== null && date !== '' && !unchanged) {
            const changes: Partial<ReportSettings> = { pull_ups_target: reps, pull_ups_by: date };
            save.mutate(changes);
        }
    };

    return (
        <form className="planner-card p-3" onSubmit={submit} aria-labelledby="pull-ups-goal">
            <h2 id="pull-ups-goal" className="font-display h4 routine-heading">
                <Target aria-hidden="true" size={20} />
                Your goal
            </h2>
            <div className="row g-2">
                <div className="col-6">
                    <label className="field-label" htmlFor="pull-ups-goal-by">
                        By
                    </label>
                    <input
                        id="pull-ups-goal-by"
                        className="field-input"
                        type="date"
                        value={date}
                        onChange={(event) => setDate(event.target.value)}
                    />
                </div>
                <div className="col-6">
                    <label className="field-label" htmlFor="pull-ups-goal-reps">
                        In one set
                    </label>
                    <input
                        id="pull-ups-goal-reps"
                        className="field-input"
                        type="number"
                        inputMode="numeric"
                        step="1"
                        min="1"
                        max={MAX_PULL_UPS}
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                    />
                </div>
            </div>
            <button
                type="submit"
                className="button-ink mt-3"
                disabled={reps === null || date === '' || unchanged || save.isPending}
            >
                Save goal
            </button>
            {save.isError && <NotSaved />}
        </form>
    );
}

const NotSaved = () => (
    <p className="small mt-2 mb-0" role="alert" style={{ color: 'var(--danger)' }}>
        That didn’t save. Please try again.
    </p>
);

/** Every entry in the range as a table: the chart's values, in words. */
function History({ entries }: { entries: PullUpEntry[] }) {
    const remove = useDeletePullUps();
    const newestFirst = [...entries].reverse();

    return (
        <section className="planner-card p-3" aria-labelledby="pull-ups-history">
            <h2 id="pull-ups-history" className="font-display h4">
                History
            </h2>
            {entries.length === 0 ? (
                <p className="text-soft small mb-0">Nothing logged in this range.</p>
            ) : (
                <div className="routine-grid-scroll">
                    <table className="history-table">
                        <thead>
                            <tr>
                                <th scope="col">Day</th>
                                <th scope="col" className="is-number">
                                    In one set
                                </th>
                                <th scope="col" className="is-number">
                                    Change
                                </th>
                                <td />
                            </tr>
                        </thead>
                        <tbody>
                            {newestFirst.map((entry, index) => {
                                const previous = newestFirst[index + 1];
                                const day = formatDay(entry.date, { weekday: 'short', ...DATE });

                                return (
                                    <tr key={entry.id}>
                                        <th scope="row">{day}</th>
                                        <td className="is-number">{entry.reps}</td>
                                        <td className="is-number text-soft">
                                            {previous ? signed(entry.reps - previous.reps) : '—'}
                                        </td>
                                        <td>
                                            <button
                                                type="button"
                                                className="icon-button is-small task-delete-always"
                                                aria-label={`Delete the entry for ${day}`}
                                                onClick={() => remove.mutate(entry.id)}
                                            >
                                                <Trash2 aria-hidden="true" size={15} />
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}
