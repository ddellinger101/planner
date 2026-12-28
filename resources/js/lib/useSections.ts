import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateSection, type Session } from '@/api/session';
import { useSession } from '@/context/SessionContext';

/** Whether a section, named by its category's slug, is turned on. */
export function useSections() {
    const hidden = useSession().household.hidden_categories ?? [];

    return { isShown: (slug: string) => !hidden.includes(slug) };
}

/** Turn a section on or off: on screen at once, put back if it doesn't save. */
export function useUpdateSection() {
    const queryClient = useQueryClient();

    return useMutation({
        // One at a time, so the answer to one doesn't undo the next.
        scope: { id: 'sections' },
        mutationFn: updateSection,
        onMutate: async ({ slug, shown }) => {
            await queryClient.cancelQueries({ queryKey: ['session'] });

            queryClient.setQueryData<Session>(['session'], (session) => {
                if (!session) {
                    return session;
                }

                const others = (session.household.hidden_categories ?? []).filter(
                    (hidden) => hidden !== slug,
                );

                return {
                    ...session,
                    household: {
                        ...session.household,
                        hidden_categories: shown ? others : [...others, slug],
                    },
                };
            });
        },
        // A section reaches into every list, count and date, and a failed change
        // needs the server's word on where things stand.
        onSettled: () => queryClient.invalidateQueries(),
    });
}
