import { useRoutines } from '@/lib/useRoutines';
import { ChefHat, ExternalLink, Sunrise } from 'lucide-react';
import { habitStyle } from '@/lib/habitIcons';
import type { CSSProperties } from 'react';
import { CHEF_URL, type Habit, type Meal } from '@/api/day';
import type { Item, ItemChanges } from '@/api/items';
import type { Category } from '@/api/session';
import MealNote from '@/components/MealNote';
import { HabitMedallion } from '@/components/Medallion';
import { childPeriods, type Period } from '@/lib/period';
import { periodLabel } from '@/lib/periodLabels';

const SLOT_ORDER = ['breakfast', 'lunch', 'dinner', 'unknown', 'snack'];

/** The week's meals from Chef, one row per day, with a line for dinner where Chef has none. */
export function WeekMeals({ week, meals }: { week: Period; meals: Meal[] }) {
    return (
        <section className="planner-card p-3 h-100" aria-labelledby="week-meals">
            <div className="d-flex align-items-center justify-content-between">
                <h2 id="week-meals" className="font-display h4 routine-heading">
                    <ChefHat aria-hidden="true" size={20} />
                    Meal plan
                </h2>
                <a className="small fw-bold" href={CHEF_URL} target="_blank" rel="noreferrer">
                    Open in Chef <ExternalLink aria-hidden="true" size={13} />
                </a>
            </div>
            <dl className="week-meals">
                {childPeriods(week).map((day) => {
                    const dayMeals = meals
                        .filter((meal) => meal.date === day.key)
                        .sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
                    const dinners = dayMeals.filter(
                        (meal) => meal.slot === 'dinner' || meal.slot === 'unknown',
                    );
                    const chefDinner = dinners.some((meal) => meal.source === 'chef');
                    const dinnerNote = chefDinner
                        ? undefined
                        : dinners.find((meal) => meal.source === 'note');

                    return (
                        <div key={day.key}>
                            <dt>{periodLabel(day).title.slice(0, 3)}</dt>
                            <dd>
                                {dayMeals
                                    .filter((meal) => meal !== dinnerNote)
                                    .map((meal) =>
                                        meal.chef_url ? (
                                            <a
                                                key={meal.id}
                                                href={meal.chef_url}
                                                target="_blank"
                                                rel="noreferrer"
                                            >
                                                {meal.title}
                                            </a>
                                        ) : (
                                            <span key={meal.id}>{meal.title}</span>
                                        ),
                                    )}
                                {/* Until Chef plans dinner, the day has a line to write one on. */}
                                {!chefDinner && (
                                    <MealNote
                                        date={day.key}
                                        slot="dinner"
                                        note={dinnerNote}
                                        label={`Dinner on ${periodLabel(day).title}`}
                                    />
                                )}
                            </dd>
                        </div>
                    );
                })}
            </dl>
        </section>
    );
}

type GridProps = {
    week: Period;
    /** The week's day tasks; the ones in a routine become rows. */
    items: Item[];
    habits: Habit[];
    categories: Category[];
    onChange: (item: Item, changes: ItemChanges) => void;
    onCheckHabit: (habit: Habit, date: string, done: boolean) => void;
    title?: string;
};

type Row = {
    key: string;
    title: string;
    color?: string;
    /** The habit it is a row of, which has an icon. */
    habit?: Habit;
    /** For each day of the week: whether it's done, or null when it doesn't apply. */
    cells: { date: string; done: boolean; toggle: () => void }[];
};

/**
 * Routines across the week: a row per habit or routine task, a column per
 * day, like the check grid in a bullet journal.
 */
export function RoutineGrid({
    week,
    items,
    habits,
    categories,
    onChange,
    onCheckHabit,
    title,
}: GridProps) {
    const { enabled, inRoutine } = useRoutines();
    const days = childPeriods(week);
    const colorOf = (categoryId: number | null) =>
        categories.find((category) => category.id === categoryId)?.color;

    const habitRows: Row[] = habits.map((habit) => ({
        key: `habit-${habit.id}`,
        title: habit.title,
        habit,
        cells: days.map((day) => {
            const done = habit.checks.some((check) => check.date === day.key && check.done);

            return { date: day.key, done, toggle: () => onCheckHabit(habit, day.key, !done) };
        }),
    }));

    // Occurrences of the same repeating task share a row; one-off routine
    // tasks are grouped by name.
    const groups = new Map<string, Item[]>();

    for (const item of items) {
        if (inRoutine(item) && item.status !== 'dropped') {
            const key = String(
                item.recurrence_parent_id ?? (item.recurrence_rule ? item.id : item.title),
            );
            groups.set(key, [...(groups.get(key) ?? []), item]);
        }
    }

    const taskRows: Row[] = [...groups.entries()].map(([key, group]) => ({
        key: `task-${key}`,
        title: group[0].title,
        color: colorOf(group[0].category_id),
        cells: group.map((item) => ({
            date: item.due_date!,
            done: item.status === 'done',
            toggle: () => onChange(item, { status: item.status === 'done' ? 'open' : 'done' }),
        })),
    }));

    const rows = [...habitRows, ...taskRows];

    return (
        <section className="planner-card p-3 h-100" aria-labelledby="routine-grid">
            <h2 id="routine-grid" className="font-display h4 routine-heading">
                <Sunrise aria-hidden="true" size={20} />
                {title ?? (enabled ? 'Routines this week' : 'Habits this week')}
            </h2>
            {rows.length === 0 ? (
                <p className="text-soft small mb-0">
                    {enabled ? 'Routine tasks and habits' : 'Habits'} will line up here, one row
                    each.
                </p>
            ) : (
                <div className="routine-grid-scroll">
                    <table className="routine-grid">
                        <thead>
                            <tr>
                                <td />
                                {days.map((day) => (
                                    <th key={day.key} scope="col">
                                        <abbr title={periodLabel(day).title}>
                                            {periodLabel(day).title.charAt(0)}
                                        </abbr>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <tr
                                    key={row.key}
                                    className={row.habit ? 'cat is-habit' : 'cat'}
                                    style={
                                        row.habit
                                            ? habitStyle(row.habit)
                                            : ({
                                                  '--cat': row.color ?? 'var(--accent)',
                                              } as CSSProperties)
                                    }
                                >
                                    <th scope="row">
                                        {row.habit ? (
                                            <span className="grid-title">
                                                <HabitMedallion habit={row.habit} size="small" />
                                                {row.title}
                                            </span>
                                        ) : (
                                            row.title
                                        )}
                                    </th>
                                    {days.map((day) => {
                                        const cell = row.cells.find(
                                            (candidate) => candidate.date === day.key,
                                        );

                                        return (
                                            <td key={day.key}>
                                                {cell && (
                                                    <button
                                                        type="button"
                                                        role="checkbox"
                                                        aria-checked={cell.done}
                                                        aria-label={`${row.title}, ${periodLabel(day).title}`}
                                                        className="grid-check"
                                                        onClick={cell.toggle}
                                                    />
                                                )}
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}
