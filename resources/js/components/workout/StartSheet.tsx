import { Shuffle, TrendingUp, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
    describeSets,
    fetchAlternatives,
    useStartWorkout,
    type Exercise,
    type Last,
    type Slot,
    type WorkoutRoutine,
} from '@/api/workouts';
import { ApiError } from '@/api/client';
import Sheet from '@/components/Sheet';
import { formatDay } from '@/lib/reports';
import { useToday } from '@/lib/useCurrentPeriod';
import { ExerciseThumb } from './ExercisePicker';

type Choice = { exercise: Exercise; last: Last | null; increase: boolean };

const choiceOf = (slot: Slot): Choice => ({
    exercise: slot.exercise,
    last: slot.last,
    increase: false,
});

/** Last time's sets only carry over when they were counted the same way. */
const usable = (slot: Slot, { last }: Choice) =>
    last?.sets.some((set) => set.measure === slot.measure) ?? false;

function stepLabel(slot: Slot, { last }: Choice): string {
    if (last?.sets.some((set) => set.measure === slot.measure && set.weight)) {
        return `+${slot.increment} lb`;
    }

    return slot.measure === 'seconds' ? '+5 sec' : '+1 rep';
}

/** Before a workout: what to go up on, and what to do differently today. */
export default function StartSheet({
    routine,
    onClose,
}: {
    routine: WorkoutRoutine;
    onClose: () => void;
}) {
    const today = useToday();
    const navigate = useNavigate();
    const start = useStartWorkout();
    const [choices, setChoices] = useState<Choice[]>(() => routine.slots.map(choiceOf));
    const [fetching, setFetching] = useState(false);
    const [failed, setFailed] = useState(false);

    const change = (index: number, changes: Partial<Choice>) =>
        setChoices((now) =>
            now.map((choice, at) => (at === index ? { ...choice, ...changes } : choice)),
        );
    const canStep = routine.slots.map((slot, index) => usable(slot, choices[index]));
    const allUp = canStep.some(Boolean) && choices.every((one, at) => one.increase || !canStep[at]);

    /** Swap the exercises at these places for fresh ones that train the same muscles. */
    const swap = async (places: number[]) => {
        setFetching(true);
        setFailed(false);

        try {
            const next = [...choices];

            // One after another, so no exercise is picked twice.
            for (const index of places) {
                const [fresh] = await fetchAlternatives(routine.slots[index].exercise_id, [
                    ...next.map((choice) => choice.exercise.id),
                    ...routine.slots.map((slot) => slot.exercise_id),
                ]);

                if (fresh) {
                    next[index] = { ...fresh, increase: false };
                }
            }

            setChoices(next);
        } catch {
            setFailed(true);
        } finally {
            setFetching(false);
        }
    };

    return (
        <Sheet title={`Start ${routine.name}`} onClose={onClose}>
            <div className="d-flex flex-wrap gap-2 mb-2">
                <button
                    type="button"
                    className="button-plain is-small"
                    aria-pressed={allUp}
                    disabled={!canStep.some(Boolean)}
                    onClick={() =>
                        setChoices(
                            choices.map((choice, at) => ({
                                ...choice,
                                increase: canStep[at] && !allUp,
                            })),
                        )
                    }
                >
                    <TrendingUp aria-hidden="true" size={14} />{' '}
                    {allUp ? 'Keep last weights' : 'Increase everything'}
                </button>
                <button
                    type="button"
                    className="button-plain is-small"
                    disabled={fetching}
                    onClick={() => void swap(choices.map((_, index) => index))}
                >
                    <Shuffle aria-hidden="true" size={14} /> Mix it up
                </button>
            </div>
            <p className="text-soft small">
                Everything opens with last time’s numbers. Turn on an increase to go up from there,
                or swap an exercise for a fresh one today; your routine stays as it is.
            </p>

            <ol className="slot-list">
                {routine.slots.map((slot, index) => {
                    const choice = choices[index];
                    const swapped = choice.exercise.id !== slot.exercise_id;

                    return (
                        <li key={slot.id}>
                            <div className="exercise-row">
                                <ExerciseThumb exercise={choice.exercise} />
                                <span className="exercise-name">
                                    {choice.exercise.name}
                                    <small>
                                        {choice.last
                                            ? `${formatDay(choice.last.date, { month: 'short', day: 'numeric' })}: ${describeSets(choice.last.sets)}`
                                            : swapped
                                              ? `In place of ${slot.exercise.name}`
                                              : 'First time'}
                                    </small>
                                </span>
                                {canStep[index] && (
                                    <button
                                        type="button"
                                        className="chip step-chip"
                                        aria-pressed={choice.increase}
                                        aria-label={`${stepLabel(slot, choice)} on ${choice.exercise.name}`}
                                        onClick={() =>
                                            change(index, { increase: !choice.increase })
                                        }
                                    >
                                        {stepLabel(slot, choice)}
                                    </button>
                                )}
                                {swapped && (
                                    <button
                                        type="button"
                                        className="icon-button is-small"
                                        aria-label={`Go back to ${slot.exercise.name}`}
                                        onClick={() => change(index, choiceOf(slot))}
                                    >
                                        <Undo2 aria-hidden="true" size={16} />
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className="icon-button is-small"
                                    aria-label={`Swap ${choice.exercise.name} for another`}
                                    disabled={fetching}
                                    onClick={() => void swap([index])}
                                >
                                    <Shuffle aria-hidden="true" size={16} />
                                </button>
                            </div>
                        </li>
                    );
                })}
            </ol>

            {(failed || start.isError) && (
                <p className="small" role="alert" style={{ color: 'var(--danger)' }}>
                    {failed
                        ? 'The swap didn’t load. Please try again.'
                        : start.error instanceof ApiError && start.error.status === 409
                          ? 'A workout is already under way. Finish or discard it first.'
                          : 'That didn’t start. Please try again.'}
                </p>
            )}

            <div className="d-flex gap-2 justify-content-end">
                <button type="button" className="button-plain" onClick={onClose}>
                    Cancel
                </button>
                <button
                    type="button"
                    className="button-ink"
                    disabled={start.isPending || fetching}
                    onClick={() =>
                        start.mutate(
                            {
                                routine_id: routine.id,
                                date: today,
                                slots: routine.slots.map((slot, index) => ({
                                    id: slot.id,
                                    exercise_id: choices[index].exercise.id,
                                    increase: choices[index].increase ? slot.increment : 0,
                                })),
                            },
                            { onSuccess: (workout) => void navigate(`/workout/${workout.id}`) },
                        )
                    }
                >
                    Start workout
                </button>
            </div>
        </Sheet>
    );
}
