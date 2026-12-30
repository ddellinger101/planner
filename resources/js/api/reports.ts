import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { Habit } from './day';
import type { Item } from './items';
import type { Measure, WorkoutType } from './workouts';

export type ReportHabit = Pick<
    Habit,
    'id' | 'title' | 'routine' | 'target_per_week' | 'active_from' | 'active_to'
> & {
    icon?: string | null;
    color?: string | null;
    /** The days it was done, oldest first. */
    done: string[];
};

export type RoutineReport = {
    habits: ReportHabit[];
};

export type ReportSet = {
    exercise_id: number;
    name: string;
    muscle: string;
    weight: number | null;
    reps: number | null;
    measure: Measure;
};

export type ReportWorkout = {
    id: number;
    date: string;
    name: string;
    type: WorkoutType;
    minutes: number | null;
    sets: ReportSet[];
};

export type ReportSettings = {
    /** Days a week every routine should get done. */
    full_days_target: number;
    workouts_target: number;
    /** The most pull-ups to reach in one set, and the day to reach it by. */
    pull_ups_target: number;
    pull_ups_by: string;
};

const range = (from: string | null, to: string) => `${from ? `from=${from}&` : ''}to=${to}`;

export function useRoutineReport(from: string | null, to: string) {
    return useQuery({
        // Under "habits", so checking one off anywhere refreshes the report.
        queryKey: ['habits', 'report', from, to],
        queryFn: () => api<RoutineReport>(`/api/reports/routines?${range(from, to)}`),
        placeholderData: (previous) => previous,
    });
}

export function useWorkoutReport(from: string | null, to: string) {
    return useQuery({
        queryKey: ['workouts', 'report', from, to],
        queryFn: () => api<ReportWorkout[]>(`/api/reports/workouts?${range(from, to)}`),
        placeholderData: (previous) => previous,
    });
}

export function useReportSettings() {
    return useQuery({
        queryKey: ['report-settings'],
        queryFn: () => api<ReportSettings>('/api/reports/settings'),
    });
}

export function useSaveReportSettings() {
    const queryClient = useQueryClient();
    const key = ['report-settings'];

    return useMutation({
        mutationFn: (changes: Partial<ReportSettings>) =>
            api<ReportSettings>('/api/reports/settings', { method: 'PATCH', body: changes }),
        onMutate: async (changes) => {
            await queryClient.cancelQueries({ queryKey: key });
            queryClient.setQueryData<ReportSettings>(
                key,
                (settings) => settings && { ...settings, ...changes },
            );
        },
        onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
    });
}

export type WeddingReport = {
    /** The Wedding category, or null if there isn't one. */
    category_id: number | null;
    /** The wedding day: the last important date in Wedding. */
    date: string | null;
    title: string | null;
    /** Every Wedding item the household has, at every level, dropped ones left out. */
    items: Item[];
};

export const WEDDING_REPORT_KEY = ['wedding-report'];

/** The wedding checklist. Shared, unlike the other reports: the wedding is both people's. */
export function useWeddingReport() {
    return useQuery({
        queryKey: WEDDING_REPORT_KEY,
        queryFn: () => api<WeddingReport>('/api/reports/wedding'),
    });
}
