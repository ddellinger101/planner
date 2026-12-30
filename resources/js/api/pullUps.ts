import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';

/** The most pull-ups done in one set on one day. */
export type PullUpEntry = { id: number; date: string; reps: number };

/** The most the server takes for one set. */
export const MAX_PULL_UPS = 200;

const KEY = ['pull-ups'];

/** Every number you have logged, oldest first. */
export function usePullUps() {
    return useQuery({ queryKey: KEY, queryFn: () => api<PullUpEntry[]>('/api/pull-ups') });
}

/** Log a day's best set; logging the same day again replaces it. */
export function useLogPullUps() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (entry: { date: string; reps: number }) =>
            api<PullUpEntry>('/api/pull-ups', { method: 'POST', body: entry }),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
    });
}

export function useDeletePullUps() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: number) => api(`/api/pull-ups/${id}`, { method: 'DELETE' }),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
    });
}
