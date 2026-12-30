import { ArrowDown, ArrowLeft, ArrowUp, Plus, Shuffle, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
    fetchAlternatives,
    fetchSuggestions,
    useDeleteWorkoutRoutine,
    useSaveWorkoutRoutine,
    WORKOUT_TYPES,
    type Exercise,
    type Measure,
    type Slot,
    type WorkoutRoutine,
    type WorkoutType,
} from '@/api/workouts';
import Sheet from '@/components/Sheet';
import { WEEKDAYS } from '@/lib/reports';
import ExercisePicker, { ExerciseThumb } from './ExercisePicker';

type Draft = Pick<Slot, 'exercise' | 'sets' | 'reps' | 'measure' | 'increment'>;

const draftOf = (exercise: Exercise): Draft =>
    // A static exercise (a plank, a wall sit) is held for time.
    exercise.force === 'static'
        ? { exercise, sets: 3, reps: 30, measure: 'seconds', increment: 5 }
        : { exercise, sets: 3, reps: 10, measure: 'reps', increment: 5 };

const within = (value: string, low: number, high: number) =>
    Math.min(high, Math.max(low, Number(value) || low));

/** Build a recurring routine, or change or delete one. */
export default function RoutineSheet({
    routine,
    onClose,
}: {
    routine: WorkoutRoutine | null;
    onClose: () => void;
}) {
    const save = useSaveWorkoutRoutine();
    const remove = useDeleteWorkoutRoutine();
    const [name, setName] = useState(routine?.name ?? 'Push');
    const [type, setType] = useState<WorkoutType>(routine?.type ?? 'push');
    const [weekdays, setWeekdays] = useState<number[]>(routine?.weekdays ?? []);
    const [slots, setSlots] = useState<Draft[]>(routine?.slots ?? []);
    const [picking, setPicking] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [fetching, setFetching] = useState(false);
    const [failed, setFailed] = useState(false);

    const taken = slots.map((slot) => slot.exercise.id);
    const change = (index: number, changes: Partial<Draft>) =>
        setSlots(slots.map((slot, at) => (at === index ? { ...slot, ...changes } : slot)));
    const move = (index: number, by: -1 | 1) => {
        const next = [...slots];
        [next[index], next[index + by]] = [next[index + by], next[index]];
        setSlots(next);
    };

    /** Run a request for exercises, saying so if it fails. */
    const ask = async (request: () => Promise<void>) => {
        setFetching(true);
        setFailed(false);

        try {
            await request();
        } catch {
            setFailed(true);
        } finally {
            setFetching(false);
        }
    };

    const saveButton = (
        <button
            type="button"
            className="button-ink"
            disabled={!name.trim() || slots.length === 0 || save.isPending}
            onClick={() => {
                setFailed(false);
                save.mutate(
                    {
                        id: routine?.id,
                        name: name.trim(),
                        type,
                        weekdays,
                        slots: slots.map((slot) => ({
                            exercise_id: slot.exercise.id,
                            // Enter can be pressed before a field is left and tidied.
                            sets: Math.round(within(String(slot.sets), 1, 20)),
                            reps: Math.round(within(String(slot.reps), 1, 3600)),
                            measure: slot.measure,
                            increment: within(String(slot.increment), 0.5, 100),
                        })),
                    },
                    { onSuccess: onClose },
                );
            }}
        >
            Save routine
        </button>
    );
    const problem = (save.isError || remove.isError || failed) && (
        <p className="small" role="alert" style={{ color: 'var(--danger)' }}>
            {failed
                ? 'The exercises didn’t load. Please try again.'
                : 'That didn’t save. Please try again.'}
        </p>
    );

    if (picking) {
        const back = () => setPicking(false);

        return (
            // Closing the list goes back to the routine, so what was added isn't lost.
            <Sheet title="Add exercises" onClose={back}>
                <ExercisePicker
                    type={type}
                    taken={taken}
                    onPick={(exercise) => setSlots([...slots, draftOf(exercise)])}
                />
                <div className="sheet-actions">
                    {problem}
                    <div className="d-flex align-items-center justify-content-between gap-2">
                        <button type="button" className="button-plain" onClick={back}>
                            <ArrowLeft aria-hidden="true" size={16} /> Back to routine (
                            {slots.length})
                        </button>
                        {saveButton}
                    </div>
                </div>
            </Sheet>
        );
    }

    return (
        <Sheet title={routine ? 'Edit routine' : 'New routine'} onClose={onClose}>
            <span className="field-label" id="routine-type">
                Kind of day
            </span>
            <div
                className="segmented is-scrolling mb-3"
                role="radiogroup"
                aria-labelledby="routine-type"
            >
                {WORKOUT_TYPES.map(({ value, label }) => (
                    <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={type === value}
                        aria-pressed={type === value}
                        onClick={() => {
                            // The name follows along until it has been made one's own.
                            if (WORKOUT_TYPES.some((one) => one.label === name)) {
                                setName(label);
                            }

                            setType(value);
                        }}
                    >
                        {label}
                    </button>
                ))}
            </div>

            <label className="field-label" htmlFor="routine-name">
                Name
            </label>
            <input
                id="routine-name"
                className="field-input mb-3"
                value={name}
                maxLength={60}
                onChange={(event) => setName(event.target.value)}
            />

            <span className="field-label" id="routine-days">
                Repeats every
            </span>
            <div className="weekday-picker mb-3" role="group" aria-labelledby="routine-days">
                {WEEKDAYS.map((label, index) => {
                    const day = index + 1;
                    const on = weekdays.includes(day);

                    return (
                        <button
                            key={label}
                            type="button"
                            aria-label={label}
                            aria-pressed={on}
                            onClick={() =>
                                setWeekdays(
                                    on ? weekdays.filter((one) => one !== day) : [...weekdays, day],
                                )
                            }
                        >
                            {label.slice(0, 2)}
                        </button>
                    );
                })}
            </div>

            <span className="field-label">Exercises</span>
            {slots.length === 0 && (
                <p className="text-soft small">
                    Pick your own, or start from a suggested set and swap what you don’t like.
                </p>
            )}
            <ol className="slot-list">
                {slots.map((slot, index) => (
                    <li key={slot.exercise.id}>
                        <div className="exercise-row">
                            <ExerciseThumb exercise={slot.exercise} />
                            <span className="exercise-name">
                                {slot.exercise.name}
                                <small>{slot.exercise.muscle}</small>
                            </span>
                            <button
                                type="button"
                                className="icon-button is-small"
                                aria-label={`Swap ${slot.exercise.name} for another`}
                                disabled={fetching}
                                onClick={() =>
                                    void ask(async () => {
                                        const [fresh] = await fetchAlternatives(
                                            slot.exercise.id,
                                            taken,
                                        );

                                        if (fresh) {
                                            change(index, draftOf(fresh.exercise));
                                        }
                                    })
                                }
                            >
                                <Shuffle aria-hidden="true" size={16} />
                            </button>
                            <button
                                type="button"
                                className="icon-button is-small"
                                aria-label={`Move ${slot.exercise.name} up`}
                                disabled={index === 0}
                                onClick={() => move(index, -1)}
                            >
                                <ArrowUp aria-hidden="true" size={15} />
                            </button>
                            <button
                                type="button"
                                className="icon-button is-small"
                                aria-label={`Move ${slot.exercise.name} down`}
                                disabled={index === slots.length - 1}
                                onClick={() => move(index, 1)}
                            >
                                <ArrowDown aria-hidden="true" size={15} />
                            </button>
                            <button
                                type="button"
                                className="icon-button is-small task-delete-always"
                                aria-label={`Remove ${slot.exercise.name}`}
                                onClick={() => setSlots(slots.filter((_, at) => at !== index))}
                            >
                                <Trash2 aria-hidden="true" size={15} />
                            </button>
                        </div>
                        <div className="slot-fields">
                            <label>
                                Sets
                                <input
                                    className="field-input"
                                    type="number"
                                    inputMode="numeric"
                                    min={1}
                                    max={20}
                                    value={slot.sets || ''}
                                    onChange={(event) =>
                                        change(index, { sets: Number(event.target.value) })
                                    }
                                    onBlur={(event) =>
                                        change(index, {
                                            sets: Math.round(within(event.target.value, 1, 20)),
                                        })
                                    }
                                />
                            </label>
                            <label>
                                Target
                                <input
                                    className="field-input"
                                    type="number"
                                    inputMode="numeric"
                                    min={1}
                                    max={3600}
                                    value={slot.reps || ''}
                                    onChange={(event) =>
                                        change(index, { reps: Number(event.target.value) })
                                    }
                                    onBlur={(event) =>
                                        change(index, {
                                            reps: Math.round(within(event.target.value, 1, 3600)),
                                        })
                                    }
                                />
                            </label>
                            <label>
                                Counted in
                                <select
                                    className="field-input"
                                    value={slot.measure}
                                    onChange={(event) =>
                                        change(index, { measure: event.target.value as Measure })
                                    }
                                >
                                    <option value="reps">reps</option>
                                    <option value="seconds">seconds</option>
                                </select>
                            </label>
                            <label>
                                Step up (lb)
                                <input
                                    className="field-input"
                                    type="number"
                                    inputMode="decimal"
                                    min={0.5}
                                    max={100}
                                    step={0.5}
                                    value={slot.increment || ''}
                                    onChange={(event) =>
                                        change(index, { increment: Number(event.target.value) })
                                    }
                                    onBlur={(event) =>
                                        change(index, {
                                            increment: within(event.target.value, 0.5, 100),
                                        })
                                    }
                                />
                            </label>
                        </div>
                    </li>
                ))}
            </ol>
            <div className="d-flex flex-wrap gap-2 mb-3">
                <button
                    type="button"
                    className="button-plain is-small"
                    onClick={() => {
                        setFailed(false);
                        setPicking(true);
                    }}
                >
                    <Plus aria-hidden="true" size={14} /> Add exercises
                </button>
                {slots.length === 0 && (
                    <button
                        type="button"
                        className="button-plain is-small"
                        disabled={fetching}
                        onClick={() =>
                            void ask(async () =>
                                setSlots((await fetchSuggestions(type)).map(draftOf)),
                            )
                        }
                    >
                        <Sparkles aria-hidden="true" size={14} /> Suggest a set
                    </button>
                )}
            </div>

            <div className="sheet-actions">
                {problem}
                {confirming && routine ? (
                    <div role="group" aria-label="Delete this routine?">
                        <p className="mb-2">
                            Delete <strong>{routine.name}</strong>? Workouts you did with it are
                            kept.
                        </p>
                        <div className="d-flex gap-2 justify-content-end">
                            <button
                                type="button"
                                className="button-plain"
                                onClick={() => setConfirming(false)}
                            >
                                Keep it
                            </button>
                            <button
                                type="button"
                                className="button-ink is-danger"
                                disabled={remove.isPending}
                                onClick={() => remove.mutate(routine.id, { onSuccess: onClose })}
                            >
                                Delete routine
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="d-flex align-items-center gap-2">
                        {routine && (
                            <button
                                type="button"
                                className="icon-button task-delete-always"
                                aria-label="Delete this routine"
                                onClick={() => setConfirming(true)}
                            >
                                <Trash2 aria-hidden="true" size={20} />
                            </button>
                        )}
                        <button type="button" className="button-plain ms-auto" onClick={onClose}>
                            Cancel
                        </button>
                        {saveButton}
                    </div>
                )}
            </div>
        </Sheet>
    );
}
