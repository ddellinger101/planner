import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';

/** What you chose for one task or event. With none, a task follows Settings and an event has none. */
export type Reminder = {
    item_id: number | null;
    event_id: number | null;
    date: string;
    mode: 'off' | 'before' | 'at';
    minutes: number | null;
    /** HH:MM, 24-hour. */
    time: string | null;
};

export type ReminderInput = ({ item_id: number } | { event_id: number }) & {
    mode: Reminder['mode'] | 'default';
    minutes?: number;
    time?: string;
};

export function useReminders(date: string) {
    return useQuery({
        queryKey: ['reminders', date],
        queryFn: () => api<Reminder[]>(`/api/reminders?date=${date}`),
    });
}

export function useSaveReminder(date: string) {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (reminder: ReminderInput) =>
            api<Reminder | null>('/api/reminders', {
                method: 'PUT',
                body: { ...reminder, date },
            }),
        onSettled: () => queryClient.invalidateQueries({ queryKey: ['reminders'] }),
    });
}
