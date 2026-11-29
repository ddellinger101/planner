import { Scale, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
    useDeleteWeight,
    useLogWeight,
    useWeightEntries,
    useWeightGoals,
    type WeightEntry,
    type WeightGoal,
} from '@/api/weight';
import WeightChart from '@/components/weight/WeightChart';
import { parsePeriod, periodContains, type Period } from '@/lib/period';
import { periodName } from '@/lib/periodLabels';
import { changes, rangeStart, RANGES, weightAverages, type Grain } from '@/lib/reports';
import { useRemembered } from '@/lib/useRemembered';
import { useToday } from '@/lib/useCurrentPeriod';
import { PointTable, TrendChart } from './charts';
import { RangePicker, Segmented, Stat } from './controls';

const VIEWS = [
    { key: 'line', label: 'Every weigh-in' },
    { key: 'average', label: 'Average' },
    { key: 'change', label: 'Change' },
    { key: 'table', label: 'Table' },
] as const;

const format = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

const signed = (value: number) =>
    `${value > 0 ? '+' : value < 0 ? '−' : ''}${format(Math.abs(value))}`;

/** Weight is personal: this only ever shows the signed-in person’s own. */
export default function WeightReports() {
    const today = useToday();
    const [range, setRange] = useRemembered(
        'reports.weight.range',
        RANGES.map(({ key }) => key),
        '3M',
    );
    const [view, setView] = useRemembered(
        'reports.weight.view',
        VIEWS.map(({ key }) => key),
        'line',
    );
    const [grain, setGrain] = useState<Grain>('week');
    const from = rangeStart(range, today);
    const entries = useWeightEntries(from, today);
    const goals = useWeightGoals();
    const list = entries.data ?? [];
    const first = list[0];
    const latest = list.at(-1);

    // The goal that applies now, the nearest-term one first.
    const currentGoal = ['week', 'month', 'quarter', 'year']
        .map((scope) =>
            (goals.data ?? []).find(
                (goal) =>
                    goal.scope === scope && periodContains(parsePeriod(goal.period_key)!, today),
            ),
        )
        .find(Boolean);

    const since = from && first && from > first.date ? from : (first?.date ?? today);
    const averages = weightAverages(list, grain, since, today);
    const pounds = (value: number) => `${format(value)} lb`;

    return (
        <>
            <div className="row g-3">
                <div className="col-12 col-xl-4 order-xl-2">
                    <LogForm today={today} />
                </div>

                <div className="col-12 col-xl-8 order-xl-1">
                    <div className="report-controls">
                        <RangePicker value={range} onChange={setRange} />
                    </div>

                    <div className="stat-tiles">
                        <Stat label="Latest" value={latest ? `${format(latest.weight)} lb` : '—'} />
                        <Stat
                            label="Change in this range"
                            value={
                                latest && first && latest !== first
                                    ? `${signed(latest.weight - first.weight)} lb`
                                    : '—'
                            }
                        />
                        <Stat
                            label={currentGoal ? `To ${currentGoal.scope} goal` : 'To goal'}
                            value={
                                currentGoal && latest
                                    ? `${signed(currentGoal.target_weight - latest.weight)} lb`
                                    : '—'
                            }
                            note={
                                currentGoal
                                    ? `Goal ${format(currentGoal.target_weight)} lb`
                                    : 'No goal set'
                            }
                        />
                    </div>

                    <section className="planner-card p-3 mt-3" aria-label="Weight over time">
                        <div className="report-controls">
                            <Segmented
                                label="View"
                                options={VIEWS}
                                value={view}
                                onChange={setView}
                            />
                            {view !== 'line' && (
                                <Segmented
                                    label="Group by"
                                    options={[
                                        { key: 'week', label: 'Week' },
                                        { key: 'month', label: 'Month' },
                                    ]}
                                    value={grain}
                                    onChange={setGrain}
                                />
                            )}
                        </div>
                        {view === 'line' && (
                            <WeightChart
                                entries={list}
                                goals={goals.data ?? []}
                                from={from ?? first?.date ?? today}
                                to={today}
                            />
                        )}
                        {view === 'average' && (
                            <TrendChart
                                points={averages}
                                kind="line"
                                name="Average weight"
                                format={pounds}
                                zero={false}
                            />
                        )}
                        {view === 'change' && (
                            <TrendChart
                                points={changes(averages)}
                                kind="bar"
                                name="Change in average weight"
                                format={(value) => `${signed(value)} lb`}
                            />
                        )}
                        {view === 'table' && (
                            <PointTable points={averages} format={pounds} name="Average" />
                        )}
                    </section>
                </div>

                <div className="col-12 order-xl-3">
                    <History entries={list} />
                </div>
            </div>
        </>
    );
}

function LogForm({ today }: { today: string }) {
    const log = useLogWeight();
    const [date, setDate] = useState(today);
    const [weight, setWeight] = useState('');
    const value = Number(weight);
    const valid = weight.trim() !== '' && value > 0 && value < 1000 && date !== '';

    const submit = (event: FormEvent) => {
        event.preventDefault();

        if (valid) {
            log.mutate({ date, weight: value }, { onSuccess: () => setWeight('') });
        }
    };

    return (
        <form className="planner-card p-3" onSubmit={submit} aria-labelledby="weight-log">
            <h2 id="weight-log" className="font-display h4 routine-heading">
                <Scale aria-hidden="true" size={20} />
                Log your weight
            </h2>
            <div className="row g-2">
                <div className="col-6 col-xl-12">
                    <label className="field-label" htmlFor="weight-log-date">
                        Day
                    </label>
                    <input
                        id="weight-log-date"
                        className="field-input"
                        type="date"
                        value={date}
                        max={today}
                        onChange={(event) => setDate(event.target.value)}
                    />
                </div>
                <div className="col-6 col-xl-12">
                    <label className="field-label" htmlFor="weight-log-value">
                        Weight (lb)
                    </label>
                    <input
                        id="weight-log-value"
                        className="field-input"
                        type="number"
                        inputMode="decimal"
                        step="0.1"
                        min="1"
                        max="999"
                        value={weight}
                        onChange={(event) => setWeight(event.target.value)}
                    />
                </div>
            </div>
            <button type="submit" className="button-ink mt-3" disabled={!valid || log.isPending}>
                Log weight
            </button>
            {log.isError && (
                <p className="small mt-2 mb-0" role="alert" style={{ color: 'var(--danger)' }}>
                    That didn’t save. Please try again.
                </p>
            )}
            <p className="text-soft small mt-2 mb-0">
                Logging a day again replaces that day’s entry. Only you can see your weight.
            </p>
        </form>
    );
}

/** Every entry in the range as a table: the chart's values, in words. */
function History({ entries }: { entries: WeightEntry[] }) {
    const remove = useDeleteWeight();
    const newestFirst = [...entries].reverse();

    return (
        <section className="planner-card p-3" aria-labelledby="weight-history">
            <h2 id="weight-history" className="font-display h4">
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
                                    Weight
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
                                const day = periodName(parsePeriod(entry.date) as Period);

                                return (
                                    <tr key={entry.id}>
                                        <th scope="row">
                                            {day}, {entry.date.slice(0, 4)}
                                        </th>
                                        <td className="is-number">{format(entry.weight)} lb</td>
                                        <td className="is-number text-soft">
                                            {previous
                                                ? signed(entry.weight - previous.weight)
                                                : '—'}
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

/** The year's weight line, for the Year view. */
export function YearWeight({ year }: { year: Period }) {
    const today = useToday();
    // A year still under way is drawn up to today, not to an empty December.
    const to = year.end < today ? year.end : year.start > today ? year.end : today;
    const entries = useWeightEntries(year.start, year.end);
    const goals = useWeightGoals();

    return (
        <section className="planner-card p-3" aria-label={`Weight in ${year.key}`}>
            <WeightChart
                entries={entries.data ?? []}
                goals={(goals.data ?? []) as WeightGoal[]}
                from={year.start}
                to={to}
            />
        </section>
    );
}
