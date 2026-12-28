import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Member } from '@/api/session';
import { useSession } from './SessionContext';

const STORAGE_KEY = 'planner.person';

/**
 * Whose planner is on screen:
 * - "default": everything shared, but only your own Personal, which is personal;
 * - "both": everything, the other person's Personal included;
 * - a member's id: that person's items, and the ones that belong to both.
 */
export type PersonView = 'default' | 'both' | number;

type PersonFilter = {
    view: PersonView;
    setView: (view: PersonView) => void;
    /** A household member's id when the view is one person's, otherwise null. */
    person: number | null;
    /** True in the default view: leave out Personal items that belong to someone else. */
    ownHealth: boolean;
    /** The signed-in person's id. */
    self: number;
};

const PersonFilterContext = createContext<PersonFilter | null>(null);

function readStored(): PersonView {
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        const id = Number(stored);

        return stored === 'both' ? 'both' : Number.isInteger(id) && id > 0 ? id : 'default';
    } catch {
        return 'default';
    }
}

/** Whose items to show. The choice is remembered on this device. */
export function PersonFilterProvider({ children }: { children: ReactNode }) {
    const { user, household } = useSession();
    const [stored, setStored] = useState(readStored);

    // Ignore a remembered person who is no longer in the household.
    const view =
        typeof stored === 'number' && !household.members.some((member) => member.id === stored)
            ? 'default'
            : stored;

    const setView = useCallback((next: PersonView) => {
        setStored(next);

        try {
            if (next === 'default') {
                window.localStorage.removeItem(STORAGE_KEY);
            } else {
                window.localStorage.setItem(STORAGE_KEY, String(next));
            }
        } catch {
            // Private browsing: the filter still works for this visit.
        }
    }, []);

    const value = useMemo(
        () => ({
            view,
            setView,
            person: typeof view === 'number' ? view : null,
            // With one person there is nobody else's Personal to leave out.
            ownHealth: view === 'default' && household.members.length > 1,
            self: user.id,
        }),
        [view, setView, household.members.length, user.id],
    );

    return <PersonFilterContext.Provider value={value}>{children}</PersonFilterContext.Provider>;
}

/**
 * The person to mark a task with, given who it is assigned to: only someone
 * else, and only in the Default and Both views, which mix two people's tasks.
 * In one person's view it is already clear. (Outside the provider, a row drawn
 * on its own shows what it is given.)
 */
export function useTaskOwner(assignee: Member | undefined): Member | undefined {
    const filter = useContext(PersonFilterContext);

    return filter === null || (filter.person === null && assignee?.id !== filter.self)
        ? assignee
        : undefined;
}

/** Whether to mark calendar events with whose they are: in the Both view only. */
export function useShowsOwners(): boolean {
    const filter = useContext(PersonFilterContext);

    return filter === null || filter.view === 'both';
}

export function usePersonFilter(): PersonFilter {
    const filter = useContext(PersonFilterContext);

    if (!filter) {
        throw new Error('usePersonFilter must be used inside PersonFilterProvider');
    }

    return filter;
}
