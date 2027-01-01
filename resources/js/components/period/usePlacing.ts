import { useCreateItem, useItemsIn, useUpdateItem, type Item } from '@/api/items';
import { childPeriods, type Period } from '@/lib/period';
import { isSameGoal } from '@/lib/sameGoal';

/**
 * Work a period's goals down into the periods inside it: a year's into its
 * quarters, a quarter's into its months, a month's into its weeks.
 */
export function usePlacing(period: Period, person: number | null) {
    const targets = childPeriods(period);
    const placed = useItemsIn(targets, person).filter((item) => item.status !== 'dropped');
    const createItem = useCreateItem();
    const updateItem = useUpdateItem();

    /** A goal belongs in a period once, so it can't be put in next to itself. */
    const isIn = (goal: Item, key: string) =>
        placed.some(
            (item) =>
                item.period_key === key &&
                (item.id === goal.id || item.parent_item_id === goal.id || isSameGoal(item, goal)),
        );

    return {
        targets,
        placed,
        isIn,
        /** Copy the larger period's goal into a smaller one, remembering which goal it serves. */
        place: (goal: Item, target: Period) => {
            if (!isIn(goal, target.key)) {
                createItem.mutate({
                    title: goal.title,
                    category_id: goal.category_id,
                    scope: target.scope,
                    period_key: target.key,
                    parent_item_id: goal.id,
                    assignee_user_id: goal.assignee_user_id,
                });
            }
        },
        /** Move what is in one of the smaller periods to another of them. */
        move: (item: Item, target: Period) => {
            if (!isIn(item, target.key)) {
                updateItem.mutate({ id: item.id, changes: { period_key: target.key } });
            }
        },
    };
}
