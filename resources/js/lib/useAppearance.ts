import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateProfile, type Session } from '@/api/session';

type Appearance = Partial<
    Pick<Session['user'], 'theme' | 'palette' | 'background' | 'routines_enabled'>
>;

/** Change how the planner looks: on screen at once, put back if it doesn't save. */
export function useAppearance() {
    const queryClient = useQueryClient();

    return useMutation({
        // One at a time, in order, so the last choice made is the one kept.
        scope: { id: 'appearance' },
        mutationFn: (changes: Appearance) => updateProfile(changes),
        onMutate: async (changes) => {
            await queryClient.cancelQueries({ queryKey: ['session'] });
            const previous = queryClient.getQueryData<Session>(['session']);

            queryClient.setQueryData<Session>(
                ['session'],
                (session) => session && { ...session, user: { ...session.user, ...changes } },
            );

            return { previous };
        },
        onError: (_error, _changes, context) =>
            queryClient.setQueryData(['session'], context?.previous),
        onSuccess: (session) => queryClient.setQueryData(['session'], session),
    });
}
