import { useRoutines } from '@/lib/useRoutines';
import { habitStyle } from '@/lib/habitIcons';
import { Link } from 'react-router';
import { useState } from 'react';
import { useReportSettings, useRoutineReport, useSaveReportSettings } from '@/api/reports';
import EmptyState from '@/components/EmptyState';
import { HabitMedallion } from '@/components/Medallion';
import {
    completion,
    isFull,
    mondayOf,
    rangeStart,
    RANGES,
    routineDays,
    routinePoints,
    routinesStart,
    weekdayCompletion,
    weeksOnTarget,
    type Grain,
    type RoutineScope,
} from '@/lib/reports';
import { useRemembered } from '@/lib/useRemembered';
import { useToday } from '@/lib/useCurrentPeriod';
import { CircleAlert, Sunrise } from 'lucide-react';
import { BarList, HeatCalendar, PointTable, TrendChart } from './charts';
import { Filter, RangePicker, Segmented, Stat } from './controls';

const VIEWS = [
    { key: 'line', label: 'Line' },
    { key: 'calendar', label: 'Calendar' },
    { key: 'weekdays', label: 'Weekdays' },
    { key: 'compare', label: 'Compare' },
    { key: 'table', label: 'Table' },
] as const;

const ROUTINES = [
    { key: 'morning', label: 'Morning routine' },
    { key: 'evening', label: 'Evening routine' },
    { key: 'anytime', label: 'Anytime habits' },
] as const;

const percent = (value: number) => `${value}%`;
const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;

/** How the routines are going: full days, completion, and each habit on its own. */
export default function RoutineReports() {
    const today = useToday();
    const { enabled } = useRoutines();
    const [range, setRange] = useRemembered(
        'reports.routines.range',
        RANGES.map(({ key }) => key),
        '3M',
    );
    const [view, setView] = useRemembered(
        'reports.routines.view',
        VIEWS.map(({ key }) => key),
        'line',
    );
    const [grain, setGrain] = useState<Grain>('week');
    const [measure, setMeasure] = useState<'full' | 'percent'>('full');
    const [chosen, setScope] = useState<RoutineScope>('all');

    const start = rangeStart(range, today);
    // Whole weeks, so the first bar isn't a partial one.
    const from = start && mondayOf(start);
    const report = useRoutineReport(from, today);
    const settings = useReportSettings();
    const save = useSaveReportSettings();

    if (report.isError || settings.isError) {
        return (
            <EmptyState icon={CircleAlert} title="This report didn’t load">
                Check your connection and try again.
            </EmptyState>
        );
    }

    if (!report.data || !settings.data) {
        return <p className="text-soft">Loading…</p>;
    }

    if (report.data.habits.length === 0) {
        return (
            <EmptyState icon={Sunrise} title="No habits to report on yet">
                Add habits under{' '}
                <Link to="/routines">{enabled ? 'Routines & Habits' : 'Habits'}</Link>, check them
                off, and this fills in.
            </EmptyState>
        );
    }

    const target = settings.data.full_days_target;
    const first = routinesStart(report.data, today);
    const since = from && from > first ? from : first;
    const habit =
        typeof chosen === 'number'
            ? report.data.habits.find((candidate) => candidate.id === chosen)
            : undefined;
    // A habit that isn't in the new range falls back to everything.
    // So does a routine, once routines are turned off.
    const scope: RoutineScope =
        (typeof chosen === 'number' && !habit) || (typeof chosen === 'string' && !enabled)
            ? 'all'
            : chosen;
    const days = routineDays(report.data, since, today, scope);
    const fullDays = days.filter(isFull).length;
    const weeks = weeksOnTarget(
        days.map((day) => ({ date: day.date, hit: isFull(day) })),
        habit ? habit.target_per_week : target,
        today,
    );
    const weekTarget = habit ? habit.target_per_week : target;
    const noun = habit ? 'day done' : 'full day';
    const nouns = habit ? 'Days done' : 'Full days';
    const points = routinePoints(days, measure, grain, today);
    const name = measure === 'full' ? nouns : 'Completion';
    const format = (value: number) =>
        measure === 'full'
            ? habit
                ? `${plural(value, 'day')} done`
                : plural(value, 'full day')
            : percent(value);
    const overall = completion(days, today);

    const compare = [
        ...ROUTINES.map(({ key, label }) => ({
            label,
            value: completion(routineDays(report.data, since, today, key), today),
        })).filter((row) => row.value !== null),
    ];
    const habits = report.data.habits.map((one) => ({
        label: one.title,
        value: completion(routineDays(report.data, since, today, one.id), today),
    }));

    return (
        <>
            <div className="report-controls">
                <RangePicker value={range} onChange={setRange} />
                <Filter
                    label="Show"
                    value={String(scope)}
                    onChange={(value) =>
                        setScope(/^\d+$/.test(value) ? Number(value) : (value as RoutineScope))
                    }
                >
                    <option value="all">{enabled ? 'All routines' : 'All habits'}</option>
                    {enabled &&
                        ROUTINES.map(({ key, label }) => (
                            <option key={key} value={key}>
                                {label}
                            </option>
                        ))}
                    <optgroup label="One habit">
                        {report.data.habits.map(({ id, title }) => (
                            <option key={id} value={id}>
                                {title}
                            </option>
                        ))}
                    </optgroup>
                </Filter>
            </div>

            <div className="stat-tiles">
                <Stat
                    label="This week"
                    value={`${weeks.current} of ${weekTarget}`}
                    note={
                        weeks.current > weekTarget
                            ? `${weeks.current - weekTarget} above target`
                            : weeks.current === weekTarget
                              ? 'Target reached'
                              : `${noun}s`
                    }
                />
                <Stat
                    label="Weeks on target"
                    value={weeks.total ? `${weeks.met} of ${weeks.total}` : '—'}
                    note={
                        weeks.total
                            ? `${Math.round((weeks.met / weeks.total) * 100)}% of weeks`
                            : undefined
                    }
                />
                <Stat
                    label="Streak"
                    value={plural(weeks.streak, 'week')}
                    note="on target in a row"
                />
                <Stat
                    label="Above target"
                    value={plural(weeks.above, 'week')}
                    note="more than the minimum"
                />
                <Stat label={nouns} value={String(fullDays)} note={`of ${days.length} days`} />
                <Stat label="Completion" value={overall === null ? '—' : percent(overall)} />
            </div>

            <section className="planner-card p-3 mt-3" aria-label="Each habit">
                <ul className="habit-rings">
                    {report.data.habits.map((one, index) => {
                        const value = habits[index].value;

                        return (
                            <li key={one.id} className="cat is-habit" style={habitStyle(one)}>
                                <button
                                    type="button"
                                    aria-pressed={scope === one.id}
                                    onClick={() => setScope(scope === one.id ? 'all' : one.id)}
                                >
                                    <HabitMedallion
                                        habit={one}
                                        size="large"
                                        ring={(value ?? 0) / 100}
                                    />
                                    <span className="ring-value">
                                        {value === null ? '—' : percent(value)}
                                    </span>
                                    {one.title}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </section>

            <section
                className="planner-card p-3 mt-3"
                aria-label={enabled ? 'Routines graph' : 'Habits graph'}
            >
                <div className="report-controls">
                    <Segmented label="View" options={VIEWS} value={view} onChange={setView} />
                    {['line', 'table'].includes(view) && (
                        <>
                            <Segmented
                                label="Measure"
                                options={[
                                    { key: 'full', label: nouns },
                                    { key: 'percent', label: 'Completion' },
                                ]}
                                value={measure}
                                onChange={setMeasure}
                            />
                            <Segmented
                                label="Group by"
                                options={[
                                    { key: 'day', label: 'Day' },
                                    { key: 'week', label: 'Week' },
                                    { key: 'month', label: 'Month' },
                                ]}
                                value={grain}
                                onChange={setGrain}
                            />
                        </>
                    )}
                </div>

                {view === 'line' && (
                    <TrendChart
                        points={points}
                        name={name}
                        format={format}
                        whole={measure === 'full'}
                        percent={measure === 'percent'}
                        max={
                            measure === 'percent'
                                ? 100
                                : grain === 'week'
                                  ? 7
                                  : grain === 'day'
                                    ? 1
                                    : undefined
                        }
                        target={
                            measure === 'full' && grain === 'week'
                                ? { value: weekTarget, label: `Target ${weekTarget} a week` }
                                : undefined
                        }
                    />
                )}
                {view === 'calendar' && (
                    <HeatCalendar
                        name={`${nouns} by date`}
                        days={days.map((day) => ({
                            date: day.date,
                            level: day.due === 0 ? null : day.done / day.due,
                            label:
                                day.due === 0
                                    ? 'nothing due'
                                    : isFull(day)
                                      ? `all ${day.due} done`
                                      : `${day.done} of ${day.due} done`,
                        }))}
                    />
                )}
                {view === 'weekdays' && (
                    <BarList
                        name="Completion by weekday"
                        rows={weekdayCompletion(days, today)}
                        format={percent}
                        max={100}
                    />
                )}
                {view === 'compare' && (
                    <>
                        {enabled && (
                            <>
                                <h3 className="field-label">Routines</h3>
                                <BarList
                                    name="Completion by routine"
                                    rows={compare}
                                    format={percent}
                                    max={100}
                                />
                            </>
                        )}
                        <h3 className="field-label mt-3">
                            Habits, against how often each is meant
                        </h3>
                        <BarList
                            name="Completion by habit"
                            rows={habits}
                            format={percent}
                            max={100}
                        />
                    </>
                )}
                {view === 'table' && <PointTable points={points} format={format} name={name} />}
            </section>

            <section className="planner-card p-3 mt-3" aria-labelledby="routine-target">
                <h2 id="routine-target" className="font-display h4">
                    Your target
                </h2>
                <div className="report-settings">
                    <label>
                        {enabled ? 'Finish every routine' : 'Finish every habit'}
                        <select
                            className="field-input"
                            aria-label="Full days a week"
                            value={target}
                            onChange={(event) =>
                                save.mutate({ full_days_target: Number(event.target.value) })
                            }
                        >
                            {[1, 2, 3, 4, 5, 6, 7].map((count) => (
                                <option key={count}>{count}</option>
                            ))}
                        </select>
                        {target === 1 ? 'day' : 'days'} a week
                    </label>
                </div>
                <p className="text-soft small mb-0">
                    A full day is one where every habit’s circle was checked off. Going past a
                    habit’s own weekly target shows as more than 100%.
                </p>
                {save.isError && (
                    <p className="small mb-0" role="alert" style={{ color: 'var(--danger)' }}>
                        That didn’t save. Please try again.
                    </p>
                )}
            </section>
        </>
    );
}
