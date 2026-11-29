import { Info, Plus } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import {
    EQUIPMENT,
    MUSCLES,
    useCreateExercise,
    useExercises,
    WORKOUT_TYPES,
    type Exercise,
    type WorkoutType,
} from '@/api/workouts';

/** An exercise's photo, or a plain tile for one without. */
export function ExerciseThumb({ exercise }: { exercise: Exercise }) {
    return (
        <span className="exercise-thumb">
            {exercise.images[0] && <img src={exercise.images[0]} alt="" loading="lazy" />}
        </span>
    );
}

/** How to do an exercise: its photos, muscles and steps. */
export function ExerciseDetails({ exercise }: { exercise: Exercise }) {
    return (
        <div className="exercise-details">
            {exercise.images.length > 0 && (
                <div className="exercise-photos">
                    {exercise.images.map((image, index) => (
                        <img
                            key={image}
                            src={image}
                            alt={`${exercise.name}, position ${index + 1}`}
                            loading="lazy"
                        />
                    ))}
                </div>
            )}
            <p className="small text-soft mb-1">
                Works {[exercise.muscle, ...(exercise.secondary_muscles ?? [])].join(', ')}
                {exercise.level && ` · ${exercise.level}`}
            </p>
            {(exercise.instructions ?? []).length > 0 ? (
                <ol>
                    {exercise.instructions!.map((step, index) => (
                        <li key={index}>{step}</li>
                    ))}
                </ol>
            ) : (
                <p className="small text-soft mb-0">No instructions for this one.</p>
            )}
        </div>
    );
}

/** Search the exercise database, or add one it doesn't have. */
export default function ExercisePicker({
    type,
    taken,
    onPick,
}: {
    type: WorkoutType;
    /** Exercises already chosen, which can't be added twice. */
    taken: number[];
    onPick: (exercise: Exercise) => void;
}) {
    const [q, setQ] = useState('');
    const [chosenType, setType] = useState<WorkoutType | ''>(type === 'other' ? '' : type);
    const [muscle, setMuscle] = useState('');
    const [equipment, setEquipment] = useState('');
    const [open, setOpen] = useState<number | null>(null);
    const [newMuscle, setNewMuscle] = useState('');
    const create = useCreateExercise();
    const filters = useDeferredValue({ q, type: chosenType, muscle, equipment });
    const found = useExercises(filters);
    const exercises = found.data?.pages.flatMap((page) => page.exercises) ?? [];
    const muscles = WORKOUT_TYPES.find(({ value }) => value === chosenType)?.muscles ?? [];

    return (
        <div className="exercise-picker">
            <input
                className="field-input"
                type="search"
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="Search exercises…"
                aria-label="Search exercises"
            />
            <div className="exercise-filters">
                <select
                    className="field-input"
                    aria-label="Kind of day"
                    value={chosenType}
                    onChange={(event) => {
                        setType(event.target.value as WorkoutType | '');
                        setMuscle('');
                    }}
                >
                    <option value="">Any day</option>
                    {WORKOUT_TYPES.filter(({ value }) => value !== 'other').map(
                        ({ value, label }) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ),
                    )}
                </select>
                <select
                    className="field-input"
                    aria-label="Muscle"
                    value={muscle}
                    onChange={(event) => setMuscle(event.target.value)}
                >
                    <option value="">Any muscle</option>
                    {(muscles.length > 0 ? muscles : MUSCLES).map((name) => (
                        <option key={name}>{name}</option>
                    ))}
                </select>
                <select
                    className="field-input"
                    aria-label="Equipment"
                    value={equipment}
                    onChange={(event) => setEquipment(event.target.value)}
                >
                    <option value="">Any equipment</option>
                    {EQUIPMENT.map((name) => (
                        <option key={name}>{name}</option>
                    ))}
                </select>
            </div>

            {found.isError ? (
                <p className="small" role="alert" style={{ color: 'var(--danger)' }}>
                    The exercises didn’t load. Check your connection.
                </p>
            ) : (
                <p className="small text-soft mb-0" aria-live="polite">
                    {found.data ? `${found.data.pages[0].total} exercises` : 'Loading…'}
                </p>
            )}

            <ul className="exercise-list" aria-label="Exercises">
                {exercises.map((exercise) => {
                    const added = taken.includes(exercise.id);

                    return (
                        <li key={exercise.id}>
                            <div className="exercise-row">
                                <ExerciseThumb exercise={exercise} />
                                <span className="exercise-name">
                                    {exercise.name}
                                    <small>
                                        {[exercise.muscle, exercise.equipment]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </small>
                                </span>
                                <button
                                    type="button"
                                    className="icon-button"
                                    aria-label={`How to do ${exercise.name}`}
                                    aria-expanded={open === exercise.id}
                                    onClick={() =>
                                        setOpen(open === exercise.id ? null : exercise.id)
                                    }
                                >
                                    <Info aria-hidden="true" size={18} />
                                </button>
                                <button
                                    type="button"
                                    className="button-plain is-small"
                                    aria-label={`Add ${exercise.name}`}
                                    disabled={added}
                                    onClick={() => onPick(exercise)}
                                >
                                    {added ? 'Added' : 'Add'}
                                </button>
                            </div>
                            {open === exercise.id && <ExerciseDetails exercise={exercise} />}
                        </li>
                    );
                })}
            </ul>

            {found.hasNextPage && (
                <button
                    type="button"
                    className="button-plain is-small"
                    disabled={found.isFetchingNextPage}
                    onClick={() => void found.fetchNextPage()}
                >
                    Show more
                </button>
            )}

            {q.trim() && found.data && (
                <div className="exercise-new">
                    <span className="small">Not here? Add “{q.trim()}” as your own:</span>
                    <select
                        className="field-input"
                        aria-label="Muscle it works"
                        value={newMuscle}
                        onChange={(event) => setNewMuscle(event.target.value)}
                    >
                        <option value="">Muscle it works…</option>
                        {MUSCLES.map((name) => (
                            <option key={name}>{name}</option>
                        ))}
                    </select>
                    <button
                        type="button"
                        className="button-plain is-small"
                        disabled={!newMuscle || create.isPending}
                        onClick={() =>
                            create.mutate(
                                {
                                    name: q.trim().slice(0, 120),
                                    muscle: newMuscle,
                                    equipment: equipment || null,
                                },
                                { onSuccess: onPick },
                            )
                        }
                    >
                        <Plus aria-hidden="true" size={14} /> Add mine
                    </button>
                    {create.isError && (
                        <span className="small" role="alert" style={{ color: 'var(--danger)' }}>
                            That didn’t save. Please try again.
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}
