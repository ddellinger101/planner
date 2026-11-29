import { ArrowLeft, CircleAlert, Info, Plus, Shuffle, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
    describeSets,
    fetchAlternatives,
    useDeleteWorkout,
    useSaveWorkout,
    useWorkout,
    type Exercise,
    type SessionExercise,
    type SessionSet,
    type Workout,
} from '@/api/workouts';
import EmptyState from '@/components/EmptyState';
import PageHeader from '@/components/PageHeader';
import Sheet from '@/components/Sheet';
import ExercisePicker, {
    ExerciseDetails,
    ExerciseThumb,
} from '@/components/workout/ExercisePicker';
import { useToday } from '@/lib/useCurrentPeriod';

/** A workout under way, or one that is finished and being looked back on. */
export default function WorkoutSession() {
    const id = Number(useParams().id);

    return <LoadedSession key={id} id={id} />;
}

function LoadedSession({ id }: { id: number }) {
    // Read before asking the server: a save sent on the way out may land, and
    // clear the draft, after the server has already answered with older sets.
    const [draft] = useState(() => readDraft(id));
    const workout = useWorkout(id);

    if (workout.data) {
        return (
            <Session
                workout={workout.data}
                // A finished workout is never laid over by what was left behind.
                draft={workout.data.finished_at === null ? draft : null}
            />
        );
    }

    return (
        <>
            <PageHeader showPersonFilter={false}>Workout</PageHeader>
            <main className="container-fluid page-body">
                {workout.isError ? (
                    <EmptyState icon={CircleAlert} title="This workout didn’t load">
                        It may have been deleted. <Link to="/workout">Back to workouts</Link>
                    </EmptyState>
                ) : (
                    <p className="text-soft">Loading…</p>
                )}
            </main>
        </>
    );
}

// Gyms have bad reception: what hasn't reached the server yet is kept on the
// device, and taken up again when the workout is next opened.
const draftKey = (id: number) => `planner.workout.${id}`;

function readDraft(id: number): SessionExercise[] | null {
    try {
        return JSON.parse(window.localStorage.getItem(draftKey(id)) ?? 'null') as
            SessionExercise[] | null;
    } catch {
        return null;
    }
}

function keepDraft(id: number, exercises: SessionExercise[] | null) {
    try {
        if (exercises) {
            window.localStorage.setItem(draftKey(id), JSON.stringify(exercises));
        } else {
            window.localStorage.removeItem(draftKey(id));
        }
    } catch {
        // Private browsing: there is just no safety net.
    }
}

const numberOrNull = (text: string, high: number) =>
    text.trim() === '' || Number.isNaN(Number(text))
        ? null
        : Math.min(high, Math.max(0, Number(text)));

/** Save shortly after each change, and again when the connection returns. */
function useAutosave(id: number, exercises: SessionExercise[], startDirty: boolean) {
    const { mutate, mutateAsync, isError, isPending } = useSaveWorkout(id);
    const latest = useRef(exercises);
    const dirty = useRef(startDirty);
    const timer = useRef(0);

    const flush = useCallback(() => {
        window.clearTimeout(timer.current);

        if (!dirty.current) {
            return;
        }

        const sent = latest.current;

        mutateAsync({ exercises: sent }).then(
            () => {
                // Anything changed since is still to be saved.
                if (latest.current === sent) {
                    dirty.current = false;
                    keepDraft(id, null);
                }
            },
            () => {
                // Shown through isError; the draft stays.
            },
        );
    }, [id, mutateAsync]);

    const changed = useCallback(
        (next: SessionExercise[]) => {
            latest.current = next;
            dirty.current = true;
            keepDraft(id, next);
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(flush, 800);
        },
        [id, flush],
    );

    /** Stop saving: the workout is finished or gone. */
    const stop = useCallback(() => {
        window.clearTimeout(timer.current);
        dirty.current = false;
        keepDraft(id, null);
    }, [id]);

    useEffect(() => {
        window.addEventListener('online', flush);
        // A draft taken up from last time is sent straight away.
        flush();

        return () => {
            window.removeEventListener('online', flush);
            flush();
        };
    }, [flush]);

    return {
        changed,
        flush,
        stop,
        hold: () => window.clearTimeout(timer.current),
        mutate,
        isError,
        isPending,
    };
}

function Session({ workout, draft }: { workout: Workout; draft: SessionExercise[] | null }) {
    const navigate = useNavigate();
    const today = useToday();
    const finished = workout.finished_at !== null;
    const [exercises, setExercises] = useState<SessionExercise[]>(draft ?? workout.exercises);
    const [date, setDate] = useState(workout.date);
    const [picking, setPicking] = useState(false);
    const [asking, setAsking] = useState<'finish' | 'discard' | null>(null);
    const [swapFailed, setSwapFailed] = useState(false);
    const remove = useDeleteWorkout();
    const autosave = useAutosave(workout.id, exercises, draft !== null);
    const sets = exercises.flatMap((one) => one.sets);
    const done = sets.filter((set) => set.done).length;

    const update = (next: SessionExercise[]) => {
        setExercises(next);

        // A finished workout is saved as a whole, when asked: saving it drops unchecked sets.
        if (!finished) {
            autosave.changed(next);
        }
    };
    const change = (index: number, changes: Partial<SessionExercise>) =>
        update(exercises.map((one, at) => (at === index ? { ...one, ...changes } : one)));

    const finish = () => {
        autosave.hold();
        autosave.mutate(
            { exercises, date, finish: true },
            {
                onSuccess: () => {
                    autosave.stop();
                    void navigate(finished ? '/workout' : '/reports/workouts');
                },
            },
        );
    };

    const swap = async (index: number) => {
        setSwapFailed(false);

        try {
            const [fresh] = await fetchAlternatives(
                exercises[index].exercise.id,
                exercises.map((one) => one.exercise.id),
            );

            if (fresh) {
                const previous = fresh.last?.sets.filter(
                    (set) => set.measure === exercises[index].measure,
                );

                change(index, {
                    exercise: fresh.exercise,
                    last: fresh.last,
                    // The other exercise's weights say nothing about this one's.
                    sets: exercises[index].sets.map((set, at) => ({
                        weight: (previous?.[at] ?? previous?.at(-1))?.weight ?? null,
                        reps: (previous?.[at] ?? previous?.at(-1))?.reps ?? set.reps,
                        done: false,
                    })),
                });
            }
        } catch {
            setSwapFailed(true);
        }
    };

    const add = (exercise: Exercise) =>
        update([
            ...exercises,
            {
                exercise,
                measure: exercise.force === 'static' ? 'seconds' : 'reps',
                last: null,
                sets: Array.from({ length: 3 }, () => ({
                    weight: null,
                    reps: exercise.force === 'static' ? 30 : 10,
                    done: false,
                })),
            },
        ]);

    return (
        <>
            <PageHeader showPersonFilter={false}>{workout.name}</PageHeader>
            <main className="container-fluid page-body workout-session">
                <div className="session-bar">
                    <Link className="small fw-bold" to="/workout">
                        <ArrowLeft aria-hidden="true" size={14} /> Workouts
                    </Link>
                    <label className="small">
                        <span className="visually-hidden">Day</span>
                        <input
                            className="field-input"
                            type="date"
                            value={date}
                            max={today}
                            onChange={(event) => {
                                const next = event.target.value;

                                if (next) {
                                    setDate(next);

                                    if (!finished) {
                                        autosave.mutate({ exercises, date: next });
                                    }
                                }
                            }}
                        />
                    </label>
                    <span className="small text-soft" aria-live="polite">
                        {done} of {sets.length} sets done
                        {!finished && autosave.isError && ' · not saved yet'}
                    </span>
                    {!finished && autosave.isError && (
                        <button
                            type="button"
                            className="button-plain is-small"
                            onClick={autosave.flush}
                        >
                            Try again
                        </button>
                    )}
                </div>
                {swapFailed && (
                    <p className="small" role="alert" style={{ color: 'var(--danger)' }}>
                        The swap didn’t load. Please try again.
                    </p>
                )}

                {exercises.length === 0 && (
                    <p className="text-soft">Add an exercise to get going.</p>
                )}

                <div className="row g-3">
                    {exercises.map((one, index) => (
                        <div
                            key={`${index}-${one.exercise.id}`}
                            className="col-12 col-lg-6 col-xxl-4"
                        >
                            <ExerciseCard
                                one={one}
                                onChange={(changes) => change(index, changes)}
                                onSwap={() => void swap(index)}
                                onRemove={() => update(exercises.filter((_, at) => at !== index))}
                            />
                        </div>
                    ))}
                </div>

                <div className="session-actions">
                    <button type="button" className="button-plain" onClick={() => setPicking(true)}>
                        <Plus aria-hidden="true" size={16} /> Add exercise
                    </button>
                    <button
                        type="button"
                        className="button-plain"
                        onClick={() => setAsking('discard')}
                    >
                        {finished ? 'Delete workout' : 'Discard'}
                    </button>
                    <button
                        type="button"
                        className="button-ink"
                        disabled={done === 0 || autosave.isPending}
                        onClick={() =>
                            done < sets.length && !finished ? setAsking('finish') : finish()
                        }
                    >
                        {finished ? 'Save changes' : 'Finish workout'}
                    </button>
                </div>
                {finished && done < sets.length && (
                    <p className="small text-soft">Sets that aren’t checked off won’t be kept.</p>
                )}
                {(remove.isError || (autosave.isError && asking === null)) && (
                    <p className="small" role="alert" style={{ color: 'var(--danger)' }}>
                        That didn’t save. Please try again.
                    </p>
                )}
            </main>

            {picking && (
                <Sheet title="Add exercises" onClose={() => setPicking(false)}>
                    <ExercisePicker
                        type={workout.type}
                        taken={exercises.map((one) => one.exercise.id)}
                        onPick={add}
                    />
                </Sheet>
            )}
            {asking === 'finish' && (
                <Sheet title="Finish now?" onClose={() => setAsking(null)}>
                    <p>
                        {sets.length - done}{' '}
                        {sets.length - done === 1 ? 'set isn’t' : 'sets aren’t'} checked off and
                        won’t be kept.
                    </p>
                    <div className="d-flex gap-2 justify-content-end">
                        <button
                            type="button"
                            className="button-plain"
                            onClick={() => setAsking(null)}
                        >
                            Keep going
                        </button>
                        <button
                            type="button"
                            className="button-ink"
                            onClick={() => {
                                setAsking(null);
                                finish();
                            }}
                        >
                            Finish
                        </button>
                    </div>
                </Sheet>
            )}
            {asking === 'discard' && (
                <Sheet
                    title={finished ? 'Delete this workout?' : 'Discard this workout?'}
                    onClose={() => setAsking(null)}
                >
                    <p>Its sets will be gone for good, from here and from your reports.</p>
                    <div className="d-flex gap-2 justify-content-end">
                        <button
                            type="button"
                            className="button-plain"
                            onClick={() => setAsking(null)}
                        >
                            Keep it
                        </button>
                        <button
                            type="button"
                            className="button-ink is-danger"
                            disabled={remove.isPending}
                            onClick={() => {
                                autosave.hold();
                                remove.mutate(workout.id, {
                                    onSuccess: () => {
                                        autosave.stop();
                                        void navigate('/workout');
                                    },
                                    onError: () => setAsking(null),
                                });
                            }}
                        >
                            {finished ? 'Delete' : 'Discard'}
                        </button>
                    </div>
                </Sheet>
            )}
        </>
    );
}

function ExerciseCard({
    one,
    onChange,
    onSwap,
    onRemove,
}: {
    one: SessionExercise;
    onChange: (changes: Partial<SessionExercise>) => void;
    onSwap: () => void;
    onRemove: () => void;
}) {
    const [open, setOpen] = useState(false);
    const { exercise, last, sets, measure } = one;
    const counted = measure === 'seconds' ? 'Seconds' : 'Reps';
    const changeSet = (index: number, changes: Partial<SessionSet>) =>
        onChange({
            sets: sets.map((set, at) => (at === index ? { ...set, ...changes } : set)),
        });

    return (
        <section className="planner-card session-card" aria-label={exercise.name}>
            <div className="exercise-row">
                <ExerciseThumb exercise={exercise} />
                <span className="exercise-name">
                    {exercise.name}
                    <small>
                        {last ? `Last time: ${describeSets(last.sets)}` : exercise.muscle}
                    </small>
                </span>
                <button
                    type="button"
                    className="icon-button is-small"
                    aria-label={`How to do ${exercise.name}`}
                    aria-expanded={open}
                    onClick={() => setOpen(!open)}
                >
                    <Info aria-hidden="true" size={17} />
                </button>
                <button
                    type="button"
                    className="icon-button is-small"
                    aria-label={`Swap ${exercise.name} for another`}
                    disabled={sets.some((set) => set.done)}
                    onClick={onSwap}
                >
                    <Shuffle aria-hidden="true" size={16} />
                </button>
                <button
                    type="button"
                    className="icon-button is-small task-delete-always"
                    aria-label={`Remove ${exercise.name}`}
                    onClick={onRemove}
                >
                    <Trash2 aria-hidden="true" size={16} />
                </button>
            </div>
            {open && <ExerciseDetails exercise={exercise} />}

            <ol className="set-list">
                <li className="set-head" aria-hidden="true">
                    <span>Set</span>
                    <span>Weight (lb)</span>
                    <span>{counted}</span>
                    <span>Done</span>
                    <span />
                </li>
                {sets.map((set, index) => (
                    <li key={index} className={`cat${set.done ? ' is-done' : ''}`}>
                        <span>{index + 1}</span>
                        <WeightInput
                            label={`Set ${index + 1} weight`}
                            value={set.weight}
                            high={9999}
                            onChange={(weight) => changeSet(index, { weight })}
                        />
                        <WeightInput
                            label={`Set ${index + 1} ${counted.toLowerCase()}`}
                            value={set.reps}
                            high={3600}
                            whole
                            onChange={(reps) => changeSet(index, { reps })}
                        />
                        <button
                            type="button"
                            role="checkbox"
                            aria-checked={set.done}
                            aria-label={`Set ${index + 1} done`}
                            className="check"
                            onClick={() => changeSet(index, { done: !set.done })}
                        >
                            <span className="check-box is-round">
                                <svg
                                    aria-hidden="true"
                                    width="16"
                                    height="16"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="3.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                                </svg>
                            </span>
                        </button>
                        <button
                            type="button"
                            className="icon-button is-small"
                            aria-label={`Remove set ${index + 1}`}
                            disabled={sets.length === 1}
                            onClick={() => onChange({ sets: sets.filter((_, at) => at !== index) })}
                        >
                            <X aria-hidden="true" size={15} />
                        </button>
                    </li>
                ))}
            </ol>
            <div className="d-flex flex-wrap gap-2">
                <button
                    type="button"
                    className="button-plain is-small"
                    disabled={sets.length >= 30}
                    onClick={() => onChange({ sets: [...sets, { ...sets.at(-1)!, done: false }] })}
                >
                    <Plus aria-hidden="true" size={14} /> Add set
                </button>
                <button
                    type="button"
                    className="button-plain is-small"
                    // Sets with no weight yet would jump from nothing.
                    disabled={!sets.some((set) => set.weight && !set.done)}
                    onClick={() =>
                        onChange({
                            sets: sets.map((set) =>
                                set.weight && !set.done
                                    ? { ...set, weight: Math.min(9999, set.weight + 5) }
                                    : set,
                            ),
                        })
                    }
                >
                    +5 lb
                </button>
            </div>
        </section>
    );
}

/** A number typed as text, so "132." on the way to "132.5" isn't tidied away. */
function WeightInput({
    label,
    value,
    high,
    whole = false,
    onChange,
}: {
    label: string;
    value: number | null;
    high: number;
    whole?: boolean;
    onChange: (value: number | null) => void;
}) {
    const [text, setText] = useState<string | null>(null);

    return (
        <input
            className="field-input"
            type="text"
            inputMode={whole ? 'numeric' : 'decimal'}
            aria-label={label}
            value={text ?? (value === null ? '' : String(value))}
            onFocus={(event) => event.target.select()}
            onChange={(event) => {
                setText(event.target.value);
                const number = numberOrNull(event.target.value.replace(',', '.'), high);
                onChange(
                    number === null
                        ? null
                        : whole
                          ? Math.round(number)
                          : Math.round(number * 10) / 10,
                );
            }}
            onBlur={() => setText(null)}
        />
    );
}
