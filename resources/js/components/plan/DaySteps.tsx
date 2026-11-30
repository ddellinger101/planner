import { useRoutines } from '@/lib/useRoutines';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, Star } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useCheckHabit, useHabitsOn, type Habit } from '@/api/day';
import { eventMinutes, eventsFor, eventsOn, useEvents } from '@/api/events';
import {
    useCreateItem,
    useDeleteItem,
    useItems,
    useOverdueItems,
    useUpdateItem,
    type Item,
    type ItemChanges,
} from '@/api/items';
import { fetchCategories } from '@/api/session';
import { useWorkoutRoutines, useWorkouts, type WorkoutRoutine } from '@/api/workouts';
import BrainDumpBoard from '@/components/brain/BrainDumpBoard';
import CategoryBox from '@/components/CategoryBox';
import { OverdueStrip } from '@/components/day/DaySidebar';
import JournalCard from '@/components/day/JournalCard';
import Timeline, { useNowMinutes } from '@/components/day/Timeline';
import HabitRow from '@/components/habits/HabitRow';
import { WorkoutMedallion } from '@/components/Medallion';
import TaskRow from '@/components/TaskRow';
import { useItemEditor } from '@/context/ItemEditorContext';
import { useSession } from '@/context/SessionContext';
import { periodFromDate, type Period } from '@/lib/period';
import { formatTime } from '@/lib/periodLabels';
import { formatDay, weekdayOf } from '@/lib/reports';
import { isSameGoal } from '@/lib/sameGoal';
import { useToday } from '@/lib/useCurrentPeriod';
import StepIntro from './StepIntro';

type StepProps = { period: Period };

/** Your own day: its tasks and the ones you share, whatever view is chosen. */
function useMyDay(date: string) {
    const { user } = useSession();
    const { inRoutine } = useRoutines();
    const items = useItems({ periodKey: date, person: user.id });
    const live = (items.data ?? []).filter((item) => item.status !== 'dropped');
    const updateItem = useUpdateItem();

    return {
        loaded: items.isSuccess,
        /** The routine checklists are kept apart from the rest of the day. */
        tasks: live.filter((item) => !inRoutine(item)),
        routine: live.filter(inRoutine),
        change: (item: Item, changes: ItemChanges) => updateItem.mutate({ id: item.id, changes }),
    };
}

const useCategories = () =>
    useQuery({ queryKey: ['categories'], queryFn: fetchCategories }).data ?? [];

const colorIn = (categories: { id: number; color: string }[], id: number | null) =>
    categories.find((category) => category.id === id)?.color;

const isChecked = (habit: Habit) => habit.checks.some((check) => check.done);

// Check in -------------------------------------------------------------------------

export function CheckIn({ period }: StepProps) {
    return (
        <>
            <StepIntro title="Check in">
                Start with what you’re grateful for, today’s affirmation, your meditation and your
                weight.
            </StepIntro>
            <div className="plan-narrow">
                <JournalCard date={period.key} />
            </div>
        </>
    );
}

// Morning habits -------------------------------------------------------------------

export function Morning({ period }: StepProps) {
    const { user } = useSession();
    const { editItem } = useItemEditor();
    const categories = useCategories();
    const habits = useHabitsOn(period.key, user.id);
    const check = useCheckHabit();
    const { routine, change } = useMyDay(period.key);
    const { enabled } = useRoutines();
    const of = (...when: Habit['routine'][]) =>
        when.flatMap((one) => (habits.data ?? []).filter((habit) => habit.routine === one));
    const tasks = routine.filter((item) => item.routine === 'morning');
    // Without routines they are one list, in the order they were put in.
    const morning = enabled ? of('morning') : (habits.data ?? []);
    const later = enabled ? of('anytime', 'evening') : [];

    const rows = (list: Habit[]) =>
        list.map((habit) => (
            <HabitRow
                key={habit.id}
                habit={habit}
                onCheck={(done) => check.mutate({ id: habit.id, date: period.key, done })}
            />
        ));

    return (
        <>
            <StepIntro title={enabled ? 'Morning habits first' : 'Habits first'}>
                Check off what’s done, and do what isn’t before the day fills up.
            </StepIntro>
            <div className="plan-narrow">
                <section
                    className="planner-card p-3 mb-3"
                    aria-label={enabled ? 'Morning habits' : 'Habits'}
                >
                    {habits.isSuccess && morning.length + tasks.length === 0 ? (
                        <p className="text-soft mb-0">
                            No {enabled && 'morning '}habits yet. Add some in{' '}
                            <Link to="/routines">{enabled ? 'Routines' : 'Habits'}</Link>.
                        </p>
                    ) : (
                        <ul className="task-list">
                            {rows(morning)}
                            {tasks.map((item) => (
                                <TaskRow
                                    key={item.id}
                                    item={item}
                                    color={colorIn(categories, item.category_id)}
                                    onChange={(changes) => change(item, changes)}
                                    onEdit={() => editItem(item)}
                                />
                            ))}
                        </ul>
                    )}
                </section>
                {later.length > 0 && (
                    <section className="planner-card p-3" aria-label="Later today">
                        <h3 className="field-label">Later today</h3>
                        <ul className="task-list">{rows(later)}</ul>
                    </section>
                )}
            </div>
        </>
    );
}

// Workout --------------------------------------------------------------------------

export function WorkoutStep({ period }: StepProps) {
    const date = period.key;
    const today = useToday();
    const routines = useWorkoutRoutines();
    const workouts = useWorkouts();
    const { tasks } = useMyDay(date);
    const active = workouts.data?.active ?? null;
    const taskFor = (routine: WorkoutRoutine) =>
        tasks.find((task) => task.workout_routine_id === routine.id);
    const isToday = (routine: WorkoutRoutine) =>
        routine.weekdays.includes(weekdayOf(date) + 1) || taskFor(routine) !== undefined;
    const list = routines.data ?? [];
    const planned = list.filter(isToday);
    const others = list.filter((routine) => !isToday(routine));

    const row = (routine: WorkoutRoutine) => (
        <WorkoutRow
            key={routine.id}
            routine={routine}
            date={date}
            task={taskFor(routine)}
            done={(workouts.data?.recent ?? []).some(
                (workout) => workout.date === date && workout.workout_routine_id === routine.id,
            )}
            canStart={date === today && workouts.isSuccess && !active}
        />
    );

    return (
        <>
            <StepIntro title="Make room for the workout">
                Give it a time and it goes on the schedule. It checks itself off when you finish.
            </StepIntro>
            <div className="plan-narrow">
                {active && date === today && (
                    <p className="planner-card workout-active">
                        <span>
                            <strong>{active.name}</strong> is under way
                        </span>
                        <Link className="button-ink is-small" to={`/workout/${active.id}`}>
                            Resume
                        </Link>
                    </p>
                )}
                {routines.isSuccess && list.length === 0 && (
                    <p className="text-soft">
                        No workout routines yet. Make one in <Link to="/workout">Workout</Link>.
                    </p>
                )}
                {planned.length > 0 && (
                    <section className="planner-card p-3 mb-3" aria-label="Today’s workout">
                        <ul className="workout-links">{planned.map(row)}</ul>
                    </section>
                )}
                {list.length > 0 && planned.length === 0 && (
                    <p className="fw-bold">A rest day, unless you’d like one of these.</p>
                )}
                {others.length > 0 && (
                    <section className="planner-card p-3" aria-label="Other workouts">
                        <h3 className="field-label">
                            {planned.length > 0 ? 'Or something else' : 'Your routines'}
                        </h3>
                        <ul className="workout-links">{others.map(row)}</ul>
                    </section>
                )}
            </div>
        </>
    );
}

type WorkoutRowProps = {
    routine: WorkoutRoutine;
    date: string;
    /** The task that puts it on this day, once it has been added. */
    task?: Item;
    done: boolean;
    canStart: boolean;
};

function WorkoutRow({ routine, date, task, done, canStart }: WorkoutRowProps) {
    const { user } = useSession();
    const categories = useCategories();
    const createItem = useCreateItem();
    const updateItem = useUpdateItem();
    const deleteItem = useDeleteItem();
    const [time, setTime] = useState('');
    const last = routine.slots
        .flatMap((slot) => (slot.last ? [slot.last.date] : []))
        .sort()
        .at(-1);
    const personal = categories.find((category) => category.slug === 'health') ?? categories[0];
    const label = `Time for ${routine.name}`;

    return (
        <li>
            <span className="workout-name">
                <WorkoutMedallion type={routine.type} />
                <span>
                    <strong>{routine.name}</strong>
                    <span className="text-soft small d-block">
                        {routine.slots.length === 1
                            ? '1 exercise'
                            : `${routine.slots.length} exercises`}
                        {last && ` · last ${formatDay(last, { month: 'short', day: 'numeric' })}`}
                    </span>
                </span>
            </span>
            {done || task?.status === 'done' ? (
                <span className="fw-bold">
                    <Check aria-hidden="true" size={16} /> Done
                </span>
            ) : (
                <span className="plan-workout-actions">
                    <input
                        // Filled in afresh when the task's own time arrives or changes.
                        key={task?.due_time ?? 'none'}
                        type="time"
                        className="field-input reminder-time"
                        aria-label={label}
                        {...(task
                            ? {
                                  defaultValue: task.due_time ?? '',
                                  onBlur: (event) => {
                                      const next = event.currentTarget.value || null;

                                      if (next !== task.due_time) {
                                          updateItem.mutate({
                                              id: task.id,
                                              changes: { due_time: next },
                                          });
                                      }
                                  },
                              }
                            : {
                                  value: time,
                                  onChange: (event) => setTime(event.currentTarget.value),
                              })}
                    />
                    {task ? (
                        <button
                            type="button"
                            className="button-plain is-small"
                            aria-label={`Remove ${routine.name} from the day`}
                            onClick={() => deleteItem.mutate({ id: task.id })}
                        >
                            Remove
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="button-plain is-small"
                            aria-label={`Add ${routine.name} to the day`}
                            disabled={createItem.isPending || !personal}
                            onClick={() =>
                                createItem.mutate({
                                    title: `Workout: ${routine.name}`,
                                    category_id: personal.id,
                                    scope: 'day',
                                    period_key: date,
                                    due_time: time || null,
                                    duration_minutes: time ? 60 : null,
                                    assignee_user_id: user.id,
                                    workout_routine_id: routine.id,
                                })
                            }
                        >
                            Add
                        </button>
                    )}
                    {canStart && (
                        <Link
                            className="button-plain is-small d-inline-flex align-items-center"
                            aria-label={`Start ${routine.name} now`}
                            to={`/workout?start=${routine.id}`}
                        >
                            Start now
                        </Link>
                    )}
                </span>
            )}
        </li>
    );
}

// Gather ---------------------------------------------------------------------------

export function Gather({ period }: StepProps) {
    const { user } = useSession();
    const today = useToday();
    const date = period.key;
    const categories = useCategories();
    const week = periodFromDate('week', date);
    const goals = useItems({ periodKey: week.key, person: user.id });
    const overdue = useOverdueItems(date === today ? today : null, user.id);
    const { tasks, loaded, change } = useMyDay(date);
    const createItem = useCreateItem();
    const open = (goals.data ?? []).filter((goal) => goal.status === 'open');

    return (
        <>
            <StepIntro title="Gather what matters">
                Bring in what’s left from earlier, this week’s goals and anything on your mind.
            </StepIntro>
            <OverdueStrip items={overdue.data ?? []} today={today} onChange={change} />
            <section className="planner-card p-3 my-3" aria-label="This week’s goals">
                <h3 className="font-display h4">This week’s goals</h3>
                {goals.isSuccess && open.length === 0 ? (
                    <p className="text-soft small mb-0">No open goals this week.</p>
                ) : (
                    <ul className="review-list">
                        {open.map((goal) => {
                            const here = tasks.some(
                                (task) => task.parent_item_id === goal.id || isSameGoal(task, goal),
                            );

                            return (
                                <li
                                    key={goal.id}
                                    className="cat"
                                    style={
                                        {
                                            '--cat': colorIn(categories, goal.category_id),
                                        } as CSSProperties
                                    }
                                >
                                    <span className="review-title">
                                        <span
                                            className="month-day-dot is-done"
                                            aria-hidden="true"
                                        />
                                        {goal.title}
                                    </span>
                                    <button
                                        type="button"
                                        className="button-plain is-small"
                                        aria-label={`Add ${goal.title} to the day`}
                                        aria-pressed={here}
                                        disabled={here || !loaded || createItem.isPending}
                                        onClick={() =>
                                            createItem.mutate({
                                                title: goal.title,
                                                category_id: goal.category_id,
                                                scope: 'day',
                                                period_key: date,
                                                parent_item_id: goal.id,
                                                starred: goal.starred,
                                                assignee_user_id: goal.assignee_user_id ?? user.id,
                                            })
                                        }
                                    >
                                        {here ? (
                                            <>
                                                <Check aria-hidden="true" size={14} /> Added
                                            </>
                                        ) : (
                                            'Add to the day'
                                        )}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>
            <h3 className="font-display section-heading">Brain Dump</h3>
            <BrainDumpBoard />
        </>
    );
}

// Organize -------------------------------------------------------------------------

export function Organize({ period }: StepProps) {
    const date = period.key;
    const { user, household } = useSession();
    const { editItem } = useItemEditor();
    const categories = useCategories();
    const { tasks, routine, change } = useMyDay(date);
    const createItem = useCreateItem();
    const deleteItem = useDeleteItem();
    const isToday = date === useToday();
    const nowMinutes = useNowMinutes(user.timezone, isToday);
    const events = useEvents(date, date);
    const dayEvents = eventsOn(eventsFor(events.data ?? [], null), date, user.timezone);

    return (
        <>
            <StepIntro title="Organize your tasks">
                Star what matters most. Drag a task onto the schedule to give it a time, or tap it
                to set one.
            </StepIntro>
            <div className="plan-organize">
                <div className="d-grid gap-3 align-content-start">
                    {categories.map((category) => (
                        <CategoryBox
                            key={category.id}
                            category={category}
                            items={tasks.filter((item) => item.category_id === category.id)}
                            members={household.members}
                            noun="task"
                            onAdd={(title) =>
                                createItem.mutate({
                                    title,
                                    category_id: category.id,
                                    scope: 'day',
                                    period_key: date,
                                    assignee_user_id: user.id,
                                })
                            }
                            onChange={change}
                            onEdit={editItem}
                            onDelete={(item) => deleteItem.mutate({ id: item.id })}
                        />
                    ))}
                </div>
                <Timeline
                    items={[...tasks, ...routine]}
                    date={date}
                    events={dayEvents.flatMap((event) => {
                        const minutes = eventMinutes(event, date, user.timezone);

                        return minutes ? [{ event, ...minutes }] : [];
                    })}
                    allDay={dayEvents.filter(
                        (event) => eventMinutes(event, date, user.timezone) === null,
                    )}
                    categories={categories}
                    members={household.members}
                    startHour={user.day_start_hour}
                    endHour={user.day_end_hour}
                    nowMinutes={nowMinutes}
                    onChange={change}
                    onEdit={editItem}
                />
            </div>
        </>
    );
}

// Done -----------------------------------------------------------------------------

function Figure({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div>
            <dt>{label}</dt>
            <dd>{children}</dd>
        </div>
    );
}

export function DayDone({ period }: StepProps) {
    const date = period.key;
    const { user } = useSession();
    const isToday = date === useToday();
    const { enabled } = useRoutines();
    const { tasks } = useMyDay(date);
    const habits = useHabitsOn(date, user.id);
    const events = useEvents(date, date);
    const dayEvents = eventsOn(eventsFor(events.data ?? [], null), date, user.timezone);
    const starred = tasks.filter((task) => task.starred && task.status === 'open');
    const workouts = tasks.filter((task) => task.workout_routine_id);
    const morningLeft = (habits.data ?? []).filter(
        (habit) => (!enabled || habit.routine === 'morning') && !isChecked(habit),
    );

    return (
        <>
            <StepIntro title="You’re set">Here’s the day you’ve planned.</StepIntro>
            <dl className="plan-summary">
                <Figure label="Tasks">{tasks.length}</Figure>
                <Figure label="Events">{dayEvents.length}</Figure>
                {isToday && (
                    <Figure label={enabled ? 'Morning habits left' : 'Habits left'}>
                        {habits.isSuccess ? morningLeft.length : '–'}
                    </Figure>
                )}
            </dl>
            {isToday && morningLeft.length > 0 && (
                <>
                    <h3 className="font-display h4">First up</h3>
                    <ul className="review-list mb-3">
                        {morningLeft.map((habit) => (
                            <li key={habit.id}>
                                <span className="review-title">
                                    <ArrowRight aria-hidden="true" size={16} />
                                    {habit.title}
                                </span>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            {starred.length > 0 && (
                <>
                    <h3 className="font-display h4">What matters most</h3>
                    <ul className="review-list mb-3">
                        {starred.map((task) => (
                            <li key={task.id}>
                                <span className="review-title">
                                    <Star aria-hidden="true" size={16} className="plan-star" />
                                    {task.title}
                                </span>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            {workouts.map((task) => (
                <p key={task.id} className="fw-bold mb-1">
                    {task.title}
                    {task.due_time && ` at ${formatTime(task.due_time)}`}
                </p>
            ))}
        </>
    );
}
