import { CircleAlert, Dumbbell } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useReportSettings, useSaveReportSettings, useWorkoutReport } from '@/api/reports';
import { typeLabel, WORKOUT_TYPES, type WorkoutType } from '@/api/workouts';
import EmptyState from '@/components/EmptyState';
import {
    daysBetween,
    measureWorkouts,
    mondayOf,
    rangeStart,
    RANGES,
    scopedWorkouts,
    weekdayOf,
    WEEKDAYS,
    weeksOnTarget,
    workoutBreakdown,
    workoutPoints,
    type Grain,
    type WorkoutMeasure,
    type WorkoutScope,
} from '@/lib/reports';
import { useRemembered } from '@/lib/useRemembered';
import { useToday } from '@/lib/useCurrentPeriod';
import { BarList, compact, HeatCalendar, PointTable, TrendChart } from './charts';
import { Filter, RangePicker, Segmented, Stat } from './controls';

const VIEWS = [
    { key: 'line', label: 'Line' },
    { key: 'bars', label: 'Bars' },
    { key: 'calendar', label: 'Calendar' },
    { key: 'weekdays', label: 'Weekdays' },
    { key: 'compare', label: 'Compare' },
    { key: 'table', label: 'Table' },
] as const;

const MEASURES: Record<WorkoutMeasure, { label: string; unit: string; whole?: boolean }> = {
    sessions: { label: 'Workouts', unit: 'workouts', whole: true },
    volume: { label: 'Weight lifted', unit: 'lb' },
    sets: { label: 'Sets', unit: 'sets', whole: true },
    reps: { label: 'Reps', unit: 'reps', whole: true },
    minutes: { label: 'Minutes', unit: 'min', whole: true },
    top: { label: 'Heaviest set', unit: 'lb' },
    max: { label: 'Estimated one-rep max', unit: 'lb' },
    seconds: { label: 'Longest hold', unit: 'sec', whole: true },
};

const OVERALL: WorkoutMeasure[] = ['sessions', 'volume', 'sets', 'reps', 'minutes'];
const ONE_EXERCISE: WorkoutMeasure[] = ['top', 'max', 'volume', 'reps', 'sets', 'seconds'];

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Workouts over time: how often, how much, and how each exercise is progressing. */
export default function WorkoutReports() {
    const today = useToday();
    const [range, setRange] = useRemembered(
        'reports.workouts.range',
        RANGES.map(({ key }) => key),
        '3M',
    );
    const [view, setView] = useRemembered(
        'reports.workouts.view',
        VIEWS.map(({ key }) => key),
        'bars',
    );
    const [grain, setGrain] = useState<Grain>('week');
    const [chosenMeasure, setMeasure] = useState<WorkoutMeasure>('sessions');
    const [chosen, setScope] = useState<WorkoutScope>('all');
    const [by, setBy] = useState<'muscle' | 'type' | 'exercise'>('muscle');

    const start = rangeStart(range, today);
    const from = start && mondayOf(start);
    const report = useWorkoutReport(from, today);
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

    if (report.data.length === 0 && range === 'All') {
        return (
            <>
                <div className="report-controls">
                    <RangePicker value={range} onChange={setRange} />
                </div>
                <EmptyState icon={Dumbbell} title="No workouts yet">
                    Finish one on the <Link to="/workout">Workout</Link> page and it shows up here.
                </EmptyState>
            </>
        );
    }

    const target = settings.data.workouts_target;
    const exercises = new Map(
        report.data.flatMap((workout) =>
            workout.sets.map((set): [number, string] => [set.exercise_id, set.name]),
        ),
    );
    const scope: WorkoutScope =
        typeof chosen === 'number' && !exercises.has(chosen) ? 'all' : chosen;
    const workouts = scopedWorkouts(report.data, scope);
    const measures = typeof scope === 'number' ? ONE_EXERCISE : OVERALL;
    const measure = measures.includes(chosenMeasure) ? chosenMeasure : measures[0];
    const { label, unit, whole } = MEASURES[measure];
    const format = (value: number) =>
        measure === 'sessions'
            ? `${value} ${value === 1 ? 'workout' : 'workouts'}`
            : `${value.toLocaleString('en-US')} ${unit}`;

    const firstDate = report.data[0]?.date ?? today;
    const since = from && from > mondayOf(firstDate) ? from : mondayOf(firstDate);
    const points = workoutPoints(workouts, measure, grain, since, today);
    const trained = new Set(workouts.map((workout) => workout.date));
    const days = daysBetween(since, today);
    const weeks = weeksOnTarget(
        days.map((date) => ({ date, hit: trained.has(date) })),
        target,
        today,
    );
    const weekdays = WEEKDAYS.map((name, index) => ({
        label: name,
        value: measureWorkouts(
            workouts.filter((workout) => weekdayOf(workout.date) === index),
            measure,
        ),
    }));
    // Sessions and minutes belong to a workout; sharing them out by muscle would double count.
    const partMeasure =
        by !== 'type' && ['sessions', 'minutes'].includes(measure) ? 'sets' : measure;
    const parts = workoutBreakdown(workouts, by, partMeasure).map((row) => ({
        ...row,
        label: by === 'type' ? typeLabel(row.label as WorkoutType) : capital(row.label),
    }));
    const dayVolume = (date: string) =>
        measureWorkouts(
            workouts.filter((workout) => workout.date === date),
            'sets',
        ) ?? 0;
    const mostSets = Math.max(1, ...[...trained].map(dayVolume));
    const top = measureWorkouts(workouts, 'top');

    return (
        <>
            <div className="report-controls">
                <RangePicker value={range} onChange={setRange} />
                <Filter
                    label="Show"
                    value={String(scope)}
                    onChange={(value) => {
                        const next = /^\d+$/.test(value) ? Number(value) : (value as WorkoutScope);
                        setScope(next);

                        // Progress on one exercise reads best workout by workout.
                        if (typeof next === 'number' && typeof scope !== 'number') {
                            setGrain('day');
                            setView('line');
                        }
                    }}
                >
                    <option value="all">All workouts</option>
                    {WORKOUT_TYPES.map(({ value, label: name }) => (
                        <option key={value} value={value}>
                            {name} days
                        </option>
                    ))}
                    <optgroup label="One exercise">
                        {[...exercises]
                            .sort(([, a], [, b]) => a.localeCompare(b))
                            .map(([id, name]) => (
                                <option key={id} value={id}>
                                    {name}
                                </option>
                            ))}
                    </optgroup>
                </Filter>
            </div>

            <div className="stat-tiles">
                {scope === 'all' ? (
                    <>
                        <Stat
                            label="This week"
                            value={`${weeks.current} of ${target}`}
                            note={
                                weeks.current > target
                                    ? `${weeks.current - target} above target`
                                    : 'workout days'
                            }
                        />
                        <Stat
                            label="Weeks on target"
                            value={weeks.total ? `${weeks.met} of ${weeks.total}` : '—'}
                            note={weeks.above > 0 ? `${weeks.above} above target` : undefined}
                        />
                    </>
                ) : (
                    top !== null && <Stat label="Heaviest set" value={`${compact(top)} lb`} />
                )}
                <Stat label="Workouts" value={String(workouts.length)} />
                <Stat
                    label="Weight lifted"
                    value={`${compact(measureWorkouts(workouts, 'volume')!)} lb`}
                    note="weight × reps"
                />
                <Stat label="Sets" value={compact(measureWorkouts(workouts, 'sets')!)} />
            </div>

            <section className="planner-card p-3 mt-3" aria-label="Workouts graph">
                <div className="report-controls">
                    <Segmented label="View" options={VIEWS} value={view} onChange={setView} />
                    {view !== 'calendar' && (
                        <Filter
                            label="Measure"
                            value={measure}
                            onChange={(value) => setMeasure(value as WorkoutMeasure)}
                        >
                            {measures.map((key) => (
                                <option key={key} value={key}>
                                    {MEASURES[key].label}
                                </option>
                            ))}
                        </Filter>
                    )}
                    {['bars', 'line', 'table'].includes(view) && (
                        <Segmented
                            label="Group by"
                            options={[
                                { key: 'day', label: 'Each day' },
                                { key: 'week', label: 'Week' },
                                { key: 'month', label: 'Month' },
                            ]}
                            value={grain}
                            onChange={setGrain}
                        />
                    )}
                    {view === 'compare' && (
                        <Segmented
                            label="Compare by"
                            options={[
                                { key: 'muscle', label: 'Muscle' },
                                { key: 'type', label: 'Day type' },
                                { key: 'exercise', label: 'Exercise' },
                            ]}
                            value={by}
                            onChange={setBy}
                        />
                    )}
                </div>

                {(view === 'bars' || view === 'line') && (
                    <TrendChart
                        points={points}
                        kind={view === 'bars' ? 'bar' : 'line'}
                        name={label}
                        format={format}
                        whole={whole}
                        zero={!['top', 'max'].includes(measure)}
                        target={
                            scope === 'all' && measure === 'sessions' && grain === 'week'
                                ? { value: target, label: `Target ${target} a week` }
                                : undefined
                        }
                    />
                )}
                {view === 'calendar' && (
                    <HeatCalendar
                        name="Workouts by date"
                        days={days.map((date) => ({
                            date,
                            level: trained.has(date) ? dayVolume(date) / mostSets : 0,
                            label: trained.has(date)
                                ? `${workouts
                                      .filter((workout) => workout.date === date)
                                      .map((workout) => workout.name)
                                      .join(', ')}, ${dayVolume(date)} sets`
                                : 'no workout',
                        }))}
                    />
                )}
                {view === 'weekdays' && (
                    <BarList name={`${label} by weekday`} rows={weekdays} format={format} />
                )}
                {view === 'compare' && (
                    <>
                        {partMeasure !== measure && (
                            <p className="text-soft small">Counted in sets.</p>
                        )}
                        <BarList
                            name={`${MEASURES[partMeasure].label} by ${by}`}
                            rows={parts}
                            format={(value) =>
                                partMeasure === measure
                                    ? format(value)
                                    : `${value} ${value === 1 ? 'set' : 'sets'}`
                            }
                        />
                    </>
                )}
                {view === 'table' && <PointTable points={points} format={format} name={label} />}
            </section>

            <section className="planner-card p-3 mt-3" aria-labelledby="workout-target">
                <h2 id="workout-target" className="font-display h4">
                    Your target
                </h2>
                <div className="report-settings">
                    <label>
                        Work out
                        <select
                            className="field-input"
                            aria-label="Workout days a week"
                            value={target}
                            onChange={(event) =>
                                save.mutate({ workouts_target: Number(event.target.value) })
                            }
                        >
                            {[1, 2, 3, 4, 5, 6, 7].map((count) => (
                                <option key={count}>{count}</option>
                            ))}
                        </select>
                        {target === 1 ? 'day' : 'days'} a week
                    </label>
                </div>
                {save.isError && (
                    <p className="small mb-0" role="alert" style={{ color: 'var(--danger)' }}>
                        That didn’t save. Please try again.
                    </p>
                )}
            </section>
        </>
    );
}
