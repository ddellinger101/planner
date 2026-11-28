import { useState } from 'react';

/** State that is kept on this device, for choices like which graph to open on. */
export function useRemembered<T extends string>(
    name: string,
    allowed: readonly T[],
    initial: T,
): [T, (value: T) => void] {
    const key = `planner.${name}`;
    const [value, setValue] = useState<T>(() => {
        try {
            const stored = window.localStorage.getItem(key) as T | null;

            return stored && allowed.includes(stored) ? stored : initial;
        } catch {
            return initial;
        }
    });

    return [
        value,
        (next) => {
            setValue(next);

            try {
                window.localStorage.setItem(key, next);
            } catch {
                // Private browsing: it simply isn't remembered.
            }
        },
    ];
}
