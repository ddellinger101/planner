import type { Item } from '@/api/items';
import { useSession } from '@/context/SessionContext';

/**
 * Routines are an advanced option, off unless someone turns it on in Settings.
 * While it's off habits are one list, and a task that belongs to a routine is
 * shown as the ordinary task it otherwise is.
 */
export function useRoutines() {
    const enabled = useSession().user.routines_enabled;

    return {
        enabled,
        inRoutine: (item: Item) => enabled && item.routine !== null,
    };
}
