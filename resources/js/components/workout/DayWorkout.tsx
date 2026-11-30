import { Check, Dumbbell } from 'lucide-react';
import { Link } from 'react-router';
import { useWorkoutRoutines, useWorkouts } from '@/api/workouts';
import { WorkoutMedallion } from '@/components/Medallion';
import { weekdayOf } from '@/lib/reports';
import { useToday } from '@/lib/useCurrentPeriod';

/** The day's workouts: those done, and the routines that fall on this weekday. */
export default function DayWorkout({ date }: { date: string }) {
    const today = useToday();
    const routines = useWorkoutRoutines();
    const workouts = useWorkouts();
    const done = (workouts.data?.recent ?? []).filter((workout) => workout.date === date);
    const active = date === today ? workouts.data?.active : null;
    const planned =
        date < today
            ? []
            : (routines.data ?? []).filter(
                  (routine) =>
                      routine.weekdays.includes(weekdayOf(date) + 1) &&
                      routine.id !== active?.workout_routine_id &&
                      !done.some((workout) => workout.workout_routine_id === routine.id),
              );

    if (done.length === 0 && planned.length === 0 && !active) {
        return null;
    }

    return (
        <section className="planner-card side-card" aria-labelledby="day-workout">
            <h2 id="day-workout" className="font-display h4 routine-heading">
                <Dumbbell aria-hidden="true" size={20} />
                Workout
            </h2>
            <ul className="workout-links">
                {active && (
                    <li>
                        <strong>
                            <WorkoutMedallion type={active.type} /> {active.name}
                        </strong>
                        <Link className="button-ink is-small" to={`/workout/${active.id}`}>
                            Resume
                        </Link>
                    </li>
                )}
                {done.map((workout) => (
                    <li key={`done-${workout.id}`}>
                        <span className="workout-name">
                            <WorkoutMedallion type={workout.type} />
                            <Check aria-hidden="true" size={16} /> {workout.name}
                            <span className="visually-hidden"> done</span>
                        </span>
                        <Link className="small fw-bold" to={`/workout/${workout.id}`}>
                            {workout.sets_count} sets
                        </Link>
                    </li>
                ))}
                {planned.map((routine) => (
                    <li key={routine.id}>
                        <strong>
                            <WorkoutMedallion type={routine.type} /> {routine.name}
                        </strong>
                        {date === today && !active ? (
                            <Link
                                className="button-ink is-small"
                                to={`/workout?start=${routine.id}`}
                            >
                                Start
                            </Link>
                        ) : (
                            <span className="small text-soft">
                                {routine.slots.length} exercises
                            </span>
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}
