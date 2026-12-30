import { ChartColumn, CircleAlert, Dumbbell, Pencil, Play, Plus } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import {
    typeLabel,
    useStartWorkout,
    useWorkoutRoutines,
    useWorkouts,
    type WorkoutRoutine,
} from '@/api/workouts';
import EmptyState from '@/components/EmptyState';
import { WorkoutMedallion } from '@/components/Medallion';
import PageHeader from '@/components/PageHeader';
import PullUpCard from '@/components/workout/PullUpCard';
import RoutineSheet from '@/components/workout/RoutineSheet';
import StartSheet from '@/components/workout/StartSheet';
import { formatDay, weekdayOf, WEEKDAYS } from '@/lib/reports';
import { useToday } from '@/lib/useCurrentPeriod';

/** Workout routines, starting one, and the latest workouts. Personal, like weight. */
export default function WorkoutPage() {
    const today = useToday();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const [editing, setEditing] = useState<WorkoutRoutine | 'new' | null>(null);
    const routines = useWorkoutRoutines();
    const workouts = useWorkouts();
    const start = useStartWorkout();
    const closeEditor = useCallback(() => setEditing(null), []);
    const closeStart = useCallback(() => setParams({}, { replace: true }), [setParams]);

    const weekday = weekdayOf(today) + 1;
    // Today's come first; the rest keep the order they were made in.
    const list = [...(routines.data ?? [])].sort(
        (a, b) => Number(b.weekdays.includes(weekday)) - Number(a.weekdays.includes(weekday)),
    );
    const active = workouts.data?.active ?? null;
    const starting = active
        ? undefined
        : list.find((routine) => String(routine.id) === params.get('start'));

    return (
        <>
            <PageHeader showPersonFilter={false}>Workout</PageHeader>
            <main className="container-fluid page-body">
                <PullUpCard today={today} />

                {active && (
                    <section className="planner-card workout-active" aria-label="Workout under way">
                        <span>
                            <strong>{active.name}</strong> is under way
                        </span>
                        <Link className="button-ink" to={`/workout/${active.id}`}>
                            Resume
                        </Link>
                    </section>
                )}

                <div className="tracker-heading workout-heading">
                    <h2 className="font-display section-heading">Your routines</h2>
                    <div className="d-flex flex-wrap gap-2">
                        <button
                            type="button"
                            className="button-plain is-small"
                            onClick={() => setEditing('new')}
                        >
                            <Plus aria-hidden="true" size={14} /> New routine
                        </button>
                        {!active && (
                            <button
                                type="button"
                                className="button-plain is-small"
                                disabled={start.isPending || !workouts.data}
                                onClick={() =>
                                    start.mutate(
                                        { routine_id: null, date: today, slots: [] },
                                        {
                                            onSuccess: (workout) =>
                                                void navigate(`/workout/${workout.id}`),
                                        },
                                    )
                                }
                            >
                                <Play aria-hidden="true" size={14} /> Empty workout
                            </button>
                        )}
                    </div>
                </div>
                {start.isError && (
                    <p className="small" role="alert" style={{ color: 'var(--danger)' }}>
                        That didn’t start. Please try again.
                    </p>
                )}

                {routines.isError || workouts.isError ? (
                    <EmptyState icon={CircleAlert} title="This page didn’t load">
                        Check your connection and try again.
                    </EmptyState>
                ) : routines.data?.length === 0 ? (
                    <EmptyState icon={Dumbbell} title="Build your first routine">
                        Make one for each kind of day (push, pull, legs, core), choose the weekdays
                        it repeats on, and fill it from a database of over 800 exercises.
                    </EmptyState>
                ) : (
                    <div className="row g-3">
                        {list.map((routine) => (
                            <div key={routine.id} className="col-12 col-md-6 col-xl-3">
                                <section
                                    className="planner-card workout-card"
                                    aria-labelledby={`routine-${routine.id}`}
                                >
                                    <div className="d-flex align-items-start gap-2">
                                        <WorkoutMedallion type={routine.type} />
                                        <div className="flex-grow-1">
                                            <h3
                                                id={`routine-${routine.id}`}
                                                className="font-display h4 mb-0"
                                            >
                                                {routine.name}
                                            </h3>
                                            <span className="small text-soft">
                                                {routine.name !== typeLabel(routine.type) &&
                                                    `${typeLabel(routine.type)} · `}
                                                {routine.weekdays.includes(weekday) && (
                                                    <strong>Today · </strong>
                                                )}
                                                {routine.weekdays
                                                    .map((day) => WEEKDAYS[day - 1].slice(0, 3))
                                                    .join(', ') || 'Any day'}
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            className="icon-button is-small"
                                            aria-label={`Edit ${routine.name}`}
                                            onClick={() => setEditing(routine)}
                                        >
                                            <Pencil aria-hidden="true" size={16} />
                                        </button>
                                    </div>
                                    <ul className="workout-card-list">
                                        {routine.slots.map((slot) => (
                                            <li key={slot.id}>
                                                <span>{slot.exercise.name}</span>
                                                <span className="text-soft">
                                                    {slot.sets} × {slot.reps}
                                                    {slot.measure === 'seconds' && ' sec'}
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                    {!active && (
                                        <button
                                            type="button"
                                            className={
                                                routine.weekdays.includes(weekday)
                                                    ? 'button-ink'
                                                    : 'button-plain'
                                            }
                                            aria-label={`Start ${routine.name}`}
                                            onClick={() => setParams({ start: String(routine.id) })}
                                        >
                                            Start
                                        </button>
                                    )}
                                </section>
                            </div>
                        ))}
                    </div>
                )}

                {(workouts.data?.recent ?? []).length > 0 && (
                    <>
                        <div className="tracker-heading">
                            <h2 className="font-display section-heading">Recent workouts</h2>
                            <Link className="small fw-bold" to="/reports/workouts">
                                <ChartColumn aria-hidden="true" size={14} /> See reports
                            </Link>
                        </div>
                        <section className="planner-card p-3">
                            <ul className="workout-links">
                                {workouts.data!.recent.map((workout) => (
                                    <li key={workout.id}>
                                        <span>
                                            <Link className="fw-bold" to={`/workout/${workout.id}`}>
                                                {workout.name}
                                            </Link>{' '}
                                            <span className="small text-soft">
                                                {formatDay(workout.date, {
                                                    weekday: 'short',
                                                    month: 'short',
                                                    day: 'numeric',
                                                })}
                                            </span>
                                        </span>
                                        <span className="small text-soft">
                                            {workout.exercise_count} exercises ·{' '}
                                            {workout.sets_count} sets
                                            {workout.minutes !== null &&
                                                ` · ${workout.minutes} min`}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    </>
                )}
            </main>

            {editing && (
                <RoutineSheet
                    key={editing === 'new' ? 'new' : editing.id}
                    routine={editing === 'new' ? null : editing}
                    onClose={closeEditor}
                />
            )}
            {starting && <StartSheet key={starting.id} routine={starting} onClose={closeStart} />}
        </>
    );
}
