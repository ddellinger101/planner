import { useQuery } from '@tanstack/react-query';
import { ArrowRightLeft, Repeat } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useUpdateItem, type Item } from '@/api/items';
import { fetchCategories } from '@/api/session';
import { assigneeOf } from '@/components/CategoryBox';
import { periodPath } from '@/components/PeriodNav';
import TaskRow, { ITEM_DRAG_TYPE } from '@/components/TaskRow';
import { useItemEditor } from '@/context/ItemEditorContext';
import { useSession } from '@/context/SessionContext';
import type { Period } from '@/lib/period';
import { periodLabel, periodName } from '@/lib/periodLabels';
import { repeatName } from '@/lib/repeats';
import { usePlacing } from './usePlacing';

type Props = {
    period: Period;
    /** The period's own goals, which can be dragged into the cards. */
    goals: Item[];
    person: number | null;
    /** What else a card shows, above and below its goals. */
    above?: (target: Period) => ReactNode;
    below?: (target: Period) => ReactNode;
};

/**
 * A year's quarters, a quarter's months or a month's weeks, each with its
 * goals. Goals are dragged from one card to another, or moved with the menu
 * on each row, which is the easier way on a phone.
 */
export default function PeriodBoard({ period, goals, person, above, below }: Props) {
    const { household } = useSession();
    const { editItem } = useItemEditor();
    const categories = useQuery({ queryKey: ['categories'], queryFn: fetchCategories });
    const updateItem = useUpdateItem();
    const { targets, placed, isIn, place, move } = usePlacing(period, person);
    const [dropTarget, setDropTarget] = useState<string | null>(null);
    const scope = targets[0].scope;
    // Every month of a year: said on each quarter's card, since its goals are a level further down.
    const further = goals.filter(
        (goal) => goal.status === 'open' && goal.repeats_every && goal.repeats_every !== scope,
    );

    const drop = (id: number, target: Period) => {
        const item = placed.find((candidate) => candidate.id === id);
        const goal = goals.find((candidate) => candidate.id === id);

        if (item) {
            move(item, target);
        } else if (goal) {
            place(goal, target);
        }
    };

    return (
        <div className="row g-3">
            {targets.map((target) => {
                const { title, subtitle } = periodLabel(target);
                const items = placed.filter((item) => item.period_key === target.key);

                return (
                    <div
                        key={target.key}
                        className={
                            targets.length === 3 ? 'col-12 col-md-4' : 'col-12 col-sm-6 col-xl-3'
                        }
                    >
                        <section
                            className={`planner-card place-period h-100${dropTarget === target.key ? ' is-drop-target' : ''}`}
                            aria-label={title}
                            onDragOver={(event) => {
                                if (event.dataTransfer.types.includes(ITEM_DRAG_TYPE)) {
                                    event.preventDefault();
                                    setDropTarget(target.key);
                                }
                            }}
                            onDragLeave={() => setDropTarget(null)}
                            onDrop={(event) => {
                                event.preventDefault();
                                setDropTarget(null);
                                drop(Number(event.dataTransfer.getData(ITEM_DRAG_TYPE)), target);
                            }}
                        >
                            <h3 className="font-display h4 mb-0">
                                <Link to={periodPath(target)}>{title}</Link>
                            </h3>
                            {scope !== 'month' && (
                                <p className="text-soft small mb-2">
                                    {subtitle.replace(/,? \d{4}$/, '')}
                                </p>
                            )}
                            {above?.(target)}
                            {items.length === 0 ? (
                                <p className="text-soft small my-2">Nothing here yet.</p>
                            ) : (
                                <ul className="task-list place-period-list">
                                    {items.map((item) => (
                                        <TaskRow
                                            key={item.id}
                                            item={item}
                                            color={
                                                categories.data?.find(
                                                    (category) => category.id === item.category_id,
                                                )?.color ?? 'var(--accent)'
                                            }
                                            assignee={assigneeOf(item, household.members)}
                                            compact
                                            draggable
                                            onChange={(changes) =>
                                                updateItem.mutate({ id: item.id, changes })
                                            }
                                            onEdit={() => editItem(item)}
                                            action={
                                                <MoveMenu
                                                    item={item}
                                                    targets={targets}
                                                    isIn={isIn}
                                                    onMove={(to) => move(item, to)}
                                                />
                                            }
                                        />
                                    ))}
                                </ul>
                            )}
                            {further.map((goal) => (
                                <p key={goal.id} className="place-period-further">
                                    <Repeat aria-hidden="true" size={13} />
                                    {repeatName(goal.repeats_every!)}: {goal.title}
                                </p>
                            ))}
                            {below?.(target)}
                        </section>
                    </div>
                );
            })}
        </div>
    );
}

/** A small button over the device's own menu: a list of the other places it can go. */
function MoveMenu({
    item,
    targets,
    isIn,
    onMove,
}: {
    item: Item;
    targets: Period[];
    isIn: (item: Item, key: string) => boolean;
    onMove: (target: Period) => void;
}) {
    return (
        <span className="icon-button move-menu">
            <ArrowRightLeft aria-hidden="true" size={16} />
            <select
                aria-label={`Move ${item.title} to another ${targets[0].scope}`}
                title="Move"
                value=""
                onChange={(event) => {
                    const target = targets.find(({ key }) => key === event.target.value);

                    if (target) {
                        onMove(target);
                    }
                }}
            >
                <option value="">Move to…</option>
                {targets
                    .filter((target) => target.key !== item.period_key)
                    .map((target) => (
                        <option
                            key={target.key}
                            value={target.key}
                            disabled={isIn(item, target.key)}
                        >
                            {periodName(target)}
                            {isIn(item, target.key) ? ' (already there)' : ''}
                        </option>
                    ))}
            </select>
        </span>
    );
}
