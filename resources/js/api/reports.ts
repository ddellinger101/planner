import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { Habit } from './day';
import type { Measure, WorkoutType } from './workouts';

export type ReportHabit = Pick<
    Habit,
    'id' | 'title' | 'routine' | 'target_per_week' | 'active_from' | 'active_to'
> & {
    /** The days it was done, oldest first. */
    done: string[];
};

export type RoutineReport = {
    habits: ReportHabit[];
    tasks: { date: string; routine: 'morning' | 'evening'; total: number; done: number }[];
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
    /** Whether a full day asks for habits meant for only some days of the week. */
    every_habit: boolean;
};

const range = (from: string | null, to: string) => `${from ? `from=${from}&` : ''}to=${to}`;

export function useRoutineReport(from: string | null, to: string) {
    return useQuery({
        // Under "habits", so checking one off anywhere refreshes the report.
        queryKey: ['habits', 'report', from, to],
        queryFn: () => api<RoutineReport>(`/api/reports/routines?${range(from, to)}`),
        placeholderData: (previous) => previous,
        // Routine tasks change elsewhere without touching this key.
        refetchOnMount: 'always',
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
