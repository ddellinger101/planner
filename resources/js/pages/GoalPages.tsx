import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { Link } from 'react-router';
import { useCheckHabit, useHabitsBetween, useMeals } from '@/api/day';
import { eventsFor, useEvents } from '@/api/events';
import { useCreateItem, useItems, useUpdateItem, type Item, type ItemChanges } from '@/api/items';
import { useGoalSummary, useImportantDates, useItemsBetween } from '@/api/planning';
import { usePendingReviews } from '@/api/review';
import { fetchCategories } from '@/api/session';
import GoalBoxes from '@/components/period/GoalBoxes';
import ImportantDates from '@/components/period/ImportantDates';
import PeriodBoard from '@/components/period/PeriodBoard';
import MonthCalendar, { calendarDays } from '@/components/period/MonthCalendar';
import { BestPart, CategoryProgress, CompletionBar } from '@/components/period/Summaries';
import { RoutineGrid, WeekMeals } from '@/components/period/WeekExtras';
import WeekStrip from '@/components/period/WeekStrip';
import WeekWeight from '@/components/period/WeekWeight';
import { MonthHabits } from '@/pages/RoutinesPage';
import { YearWeight } from '@/components/reports/WeightReports';
import { useItemEditor } from '@/context/ItemEditorContext';
import { useReview } from '@/context/PlannerContexts';
import { usePersonFilter } from '@/context/PersonFilterContext';
import { useSession } from '@/context/SessionContext';
import { childPeriods, parsePeriod, type Period } from '@/lib/period';
import PlanLink from '@/components/plan/PlanLink';
import { periodLabel, periodShortName } from '@/lib/periodLabels';
import { fallbackCategory } from '@/lib/categories';
import { useToday } from '@/lib/useCurrentPeriod';

const useCategories = () =>
    useQuery({ queryKey: ['categories'], queryFn: fetchCategories }).data ?? [];

/** Shown on a period view while the period before it still needs its review. */
function ReviewBanner({ period }: { period: Period }) {
    const pending = usePendingReviews();
    const { openReview } = useReview();
    const due = (pending.data ?? []).find(
        (entry) => entry.scope === period.scope && entry.next_period_key === period.key,
    );

    if (!due) {
        return null;
    }

    const name = periodShortName(parsePeriod(due.period_key)!);

    return (
        <div className="planner-card review-banner" role="status">
            <p>
                <History aria-hidden="true" size={18} />
                {due.open_count === 1 ? '1 item is' : `${due.open_count} items are`} still open from{' '}
                {name}.
            </p>
            <button
                type="button"
                className="button-ink is-small"
                onClick={() => openReview(due.period_key)}
            >
                Review {name}
            </button>
        </div>
    );
}

function SectionHeading({ children }: { children: string }) {
    return <h2 className="font-display section-heading">{children}</h2>;
}

export function WeekPage({ period }: { period: Period }) {
    const { household, user } = useSession();
    const { person } = usePersonFilter();
    const { editItem } = useItemEditor();
    const today = useToday();
    const categories = useCategories();
    const tasks = useItemsBetween(period.start, period.end, person);
    const dates = useImportantDates(period.start, period.end);
    const meals = useMeals(period.start, period.end);
    const events = useEvents(period.start, period.end);
    // Routines and habits are personal: always your own, whatever view is chosen.
    const ownTasks = useItemsBetween(period.start, period.end, user.id);
    const habits = useHabitsBetween(period.start, period.end, user.id);
    const createItem = useCreateItem();
    const updateItem = useUpdateItem();
    const checkHabit = useCheckHabit();

    const change = (item: Item, changes: ItemChanges) =>
        updateItem.mutate({ id: item.id, changes });
    // A task added from a day column has no category yet; Home until it's edited.
    const other = fallbackCategory(categories);

    return (
        <>
            <ReviewBanner period={period} />
            <div className="row g-3 align-items-stretch">
                <div className="col-12 col-lg-5">
                    <BestPart key={period.key} period={period} />
                </div>
                <div className="col-12 col-lg-auto d-flex align-items-center">
                    <PlanLink period={period} />
                </div>
                <div className="col-12 col-lg">
                    <WeekWeight week={period} today={today} />
                </div>
            </div>

            <SectionHeading>Weekly goals</SectionHeading>
            <GoalBoxes period={period} />

            <SectionHeading>Day by day</SectionHeading>
            <WeekStrip
                week={period}
                items={tasks.data ?? []}
                dates={dates.data ?? []}
                events={eventsFor(events.data ?? [], person)}
                categories={categories}
                members={household.members}
                today={today}
                onAdd={(date, title) =>
                    createItem.mutate({
                        title,
                        category_id: other?.id ?? null,
                        scope: 'day',
                        period_key: date,
                    })
                }
                onChange={change}
                onEdit={editItem}
            />

            <div className="row g-3 mt-1">
                <div className="col-12 col-lg-5">
                    <WeekMeals week={period} meals={meals.data ?? []} />
                </div>
                <div className="col-12 col-lg-7">
                    <RoutineGrid
                        week={period}
                        items={ownTasks.data ?? []}
                        habits={habits.data ?? []}
                        categories={categories}
                        onChange={change}
                        onCheckHabit={(habit, date, done) =>
                            checkHabit.mutate({ id: habit.id, date, done })
                        }
                    />
                </div>
            </div>
        </>
    );
}

export function MonthPage({ period }: { period: Period }) {
    const { person } = usePersonFilter();
    const today = useToday();
    const categories = useCategories();
    const goals = useItems({ periodKey: period.key, person });
    const days = calendarDays(period);
    const from = days[0].key;
    const to = days.at(-1)!.key;
    const tasks = useItemsBetween(from, to, person);
    const gridDates = useImportantDates(from, to);
    const events = useEvents(from, to);

    return (
        <>
            <ReviewBanner period={period} />
            <div className="row g-3 align-items-stretch">
                <div className="col-12 col-lg-5">
                    <BestPart key={period.key} period={period} />
                </div>
                <div className="col-12 col-lg-auto d-flex align-items-center">
                    <PlanLink period={period} />
                </div>
                <div className="col-12 col-lg">
                    <CategoryProgress
                        title="Goal progress"
                        categories={categories}
                        items={goals.data ?? []}
                    />
                </div>
            </div>

            <SectionHeading>Monthly goals</SectionHeading>
            <GoalBoxes period={period} />

            <SectionHeading>Week by week</SectionHeading>
            <PeriodBoard period={period} goals={goals.data ?? []} person={person} />

            <SectionHeading>Calendar</SectionHeading>
            <div className="row g-3">
                <div className="col-12 col-xl-8">
                    <div className="planner-card p-2 p-md-3">
                        <MonthCalendar
                            month={period}
                            items={tasks.data ?? []}
                            dates={gridDates.data ?? []}
                            events={eventsFor(events.data ?? [], person)}
                            categories={categories}
                            today={today}
                        />
                    </div>
                </div>
                <div className="col-12 col-xl-4">
                    <ImportantDates
                        key={period.key}
                        month={period}
                        // The grid also shows days from the months either side.
                        dates={(gridDates.data ?? []).filter(
                            (date) =>
                                date.occurs_on >= period.start && date.occurs_on <= period.end,
                        )}
                    />
                </div>
            </div>

            <SectionHeading>Habits</SectionHeading>
            <MonthHabits month={period} />
        </>
    );
}

export function QuarterPage({ period }: { period: Period }) {
    const { person } = usePersonFilter();
    const today = useToday();
    const categories = useCategories();
    const months = childPeriods(period);
    const goals = useItems({ periodKey: period.key, person });
    const tasks = useItemsBetween(period.start, period.end, person);
    const dates = useImportantDates(period.start, period.end);
    const summary = useGoalSummary(
        months.map((month) => month.key),
        person,
    );

    return (
        <>
            <ReviewBanner period={period} />
            <PlanLink period={period} />
            <SectionHeading>Quarter goals</SectionHeading>
            <GoalBoxes period={period} />

            <SectionHeading>The three months</SectionHeading>
            <PeriodBoard
                period={period}
                goals={goals.data ?? []}
                person={person}
                above={(month) => (
                    <CompletionBar
                        label="Monthly goals"
                        {...(summary.data?.[month.key] ?? { total: 0, done: 0 })}
                    />
                )}
                below={(month) => (
                    <MonthCalendar
                        month={month}
                        items={tasks.data ?? []}
                        dates={dates.data ?? []}
                        categories={categories}
                        today={today}
                        compact
                    />
                )}
            />
        </>
    );
}

export function YearPage({ period }: { period: Period }) {
    const { person } = usePersonFilter();
    const quarters = childPeriods(period);
    const goals = useItems({ periodKey: period.key, person });
    const summary = useGoalSummary(
        quarters.map((quarter) => quarter.key),
        person,
    );

    return (
        <>
            <ReviewBanner period={period} />
            <PlanLink period={period} />
            <SectionHeading>One-year goals</SectionHeading>
            <GoalBoxes period={period} />

            <SectionHeading>The four quarters</SectionHeading>
            <PeriodBoard
                period={period}
                goals={goals.data ?? []}
                person={person}
                above={(quarter) => (
                    <CompletionBar
                        label="Quarter goals"
                        {...(summary.data?.[quarter.key] ?? { total: 0, done: 0 })}
                    />
                )}
                below={(quarter) => (
                    <ul className="quarter-months">
                        {childPeriods(quarter).map((month) => (
                            <li key={month.key}>
                                <Link to={`/month/${month.key}`}>{periodLabel(month).title}</Link>
                            </li>
                        ))}
                    </ul>
                )}
            />

            <SectionHeading>Weight this year</SectionHeading>
            <YearWeight year={period} />
        </>
    );
}
