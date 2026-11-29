import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';

export type WorkoutType = 'push' | 'pull' | 'legs' | 'core' | 'other';
export type Measure = 'reps' | 'seconds';

/** Keep the muscles in step with `WorkoutType::muscles()` on the server. */
export const WORKOUT_TYPES: { value: WorkoutType; label: string; muscles: string[] }[] = [
    { value: 'push', label: 'Push', muscles: ['chest', 'shoulders', 'triceps'] },
    {
        value: 'pull',
        label: 'Pull',
        muscles: ['lats', 'middle back', 'traps', 'biceps', 'forearms', 'lower back'],
    },
    {
        value: 'legs',
        label: 'Legs',
        muscles: ['quadriceps', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'],
    },
    { value: 'core', label: 'Core', muscles: ['abdominals', 'lower back'] },
    { value: 'other', label: 'Other', muscles: [] },
];

export const typeLabel = (type: WorkoutType) =>
    WORKOUT_TYPES.find(({ value }) => value === type)!.label;

export const MUSCLES = [
    ...new Set([...WORKOUT_TYPES.flatMap(({ muscles }) => muscles), 'neck']),
].sort();

export const EQUIPMENT = [
    'barbell',
    'dumbbell',
    'machine',
    'cable',
    'body only',
    'kettlebells',
    'bands',
    'e-z curl bar',
    'exercise ball',
    'medicine ball',
    'foam roll',
    'other',
];

export type Exercise = {
    id: number;
    source: string;
    name: string;
    category: string | null;
    force: string | null;
    level: string | null;
    mechanic: string | null;
    equipment: string | null;
    muscle: string;
    secondary_muscles: string[] | null;
    instructions: string[] | null;
    images: string[];
};

/** What was done the last time, in any finished workout. */
export type Last = {
    date: string;
    sets: { weight: number | null; reps: number | null; measure: Measure }[];
};

export type Slot = {
    id: number;
    exercise_id: number;
    exercise: Exercise;
    sets: number;
    reps: number;
    measure: Measure;
    increment: number;
    last: Last | null;
};

export type WorkoutRoutine = {
    id: number;
    name: string;
    type: WorkoutType;
    /** 1 for Monday to 7 for Sunday. */
    weekdays: number[];
    slots: Slot[];
};

export type RoutineInput = Omit<WorkoutRoutine, 'id' | 'slots'> & {
    id?: number;
    slots: Pick<Slot, 'exercise_id' | 'sets' | 'reps' | 'measure' | 'increment'>[];
};

export type WorkoutSummary = {
    id: number;
    workout_routine_id: number | null;
    name: string;
    type: WorkoutType;
    date: string;
    started_at: string;
    finished_at: string | null;
};

export type SessionSet = { weight: number | null; reps: number | null; done: boolean };

export type SessionExercise = {
    exercise: Exercise;
    measure: Measure;
    last: Last | null;
    sets: SessionSet[];
};

export type Workout = WorkoutSummary & {
    minutes: number | null;
    exercises: SessionExercise[];
};

export type WorkoutList = {
    active: WorkoutSummary | null;
    recent: (WorkoutSummary & {
        minutes: number | null;
        sets_count: number;
        exercise_count: number;
    })[];
};

const formatNumber = (value: number) =>
    Number.isInteger(value) ? String(value) : value.toFixed(1);

/** "135 × 8, 8, 6" when the weight didn't change, "135 × 8, 140 × 6" when it did. */
export function describeSets(sets: Last['sets']): string {
    const unit = (measure: Measure) => (measure === 'seconds' ? ' sec' : '');

    if (sets.every((set) => set.weight === sets[0]?.weight)) {
        const counts = sets.map((set) => set.reps ?? 0).join(', ');
        const weight = sets[0]?.weight;

        return weight
            ? `${formatNumber(weight)} lb × ${counts}${unit(sets[0].measure)}`
            : `${counts}${sets[0]?.measure === 'seconds' ? ' sec' : ' reps'}`;
    }

    return sets
        .map(
            (set) =>
                `${set.weight ? `${formatNumber(set.weight)} × ` : ''}${set.reps ?? 0}${unit(set.measure)}`,
        )
        .join(', ');
}

// Exercises --------------------------------------------------------------------

export type ExerciseFilters = {
    q: string;
    type: WorkoutType | '';
    muscle: string;
    equipment: string;
};

export function useExercises(filters: ExerciseFilters) {
    return useInfiniteQuery({
        queryKey: ['exercises', filters],
        queryFn: ({ pageParam }) =>
            api<{ total: number; exercises: Exercise[] }>(
                `/api/exercises?${new URLSearchParams({ ...filters, page: String(pageParam) })}`,
            ),
        initialPageParam: 1,
        getNextPageParam: (last, pages) =>
            pages.reduce((count, page) => count + page.exercises.length, 0) < last.total &&
            last.exercises.length > 0
                ? pages.length + 1
                : undefined,
        placeholderData: (previous) => previous,
    });
}

export function useCreateExercise() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (exercise: { name: string; muscle: string; equipment: string | null }) =>
            api<Exercise>('/api/exercises', { method: 'POST', body: exercise }),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['exercises'] }),
    });
}

/** Others that train the same muscle, the freshest first. */
export const fetchAlternatives = (id: number, except: number[]) =>
    api<{ exercise: Exercise; last: Last | null }[]>(
        `/api/exercises/${id}/alternatives?${except.map((other) => `except[]=${other}`).join('&')}`,
    );

export const fetchSuggestions = (type: WorkoutType) =>
    api<Exercise[]>(`/api/exercises/suggest?type=${type}`);

// Routines ---------------------------------------------------------------------

export function useWorkoutRoutines() {
    return useQuery({
        // Under "workouts": finishing one changes what each routine did last time.
        queryKey: ['workouts', 'routines'],
        queryFn: () => api<WorkoutRoutine[]>('/api/workout-routines'),
    });
}

export function useSaveWorkoutRoutine() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ id, ...routine }: RoutineInput) =>
            id === undefined
                ? api<WorkoutRoutine>('/api/workout-routines', { method: 'POST', body: routine })
                : api<WorkoutRoutine>(`/api/workout-routines/${id}`, {
                      method: 'PUT',
                      body: routine,
                  }),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workouts'] }),
    });
}

export function useDeleteWorkoutRoutine() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: number) => api(`/api/workout-routines/${id}`, { method: 'DELETE' }),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workouts'] }),
    });
}

// Workouts ---------------------------------------------------------------------

export function useWorkouts() {
    return useQuery({
        queryKey: ['workouts', 'list'],
        queryFn: () => api<WorkoutList>('/api/workouts'),
    });
}

export function useWorkout(id: number) {
    return useQuery({
        // Not under "workouts": a save must never reload the form being typed in.
        queryKey: ['workout', id],
        queryFn: () => api<Workout>(`/api/workouts/${id}`),
        staleTime: Infinity,
        gcTime: 0,
    });
}

export function useStartWorkout() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (start: {
            routine_id: number | null;
            date: string;
            slots: { id: number; exercise_id: number; increase: number }[];
        }) => api<Workout>('/api/workouts', { method: 'POST', body: start }),
        onSettled: () => queryClient.invalidateQueries({ queryKey: ['workouts'] }),
    });
}

export function useSaveWorkout(id: number) {
    const queryClient = useQueryClient();

    return useMutation({
        // One save at a time, in order, so an older one can't land last.
        scope: { id: `workout-${id}` },
        // Try at once even when the browser thinks it's offline; a failure is shown and retried.
        networkMode: 'always',
        mutationFn: ({
            exercises,
            ...rest
        }: {
            exercises: SessionExercise[];
            date?: string;
            finish?: boolean;
        }) =>
            api<Workout>(`/api/workouts/${id}`, {
                method: 'PUT',
                body: {
                    ...rest,
                    exercises: exercises.map(({ exercise, measure, sets }) => ({
                        exercise_id: exercise.id,
                        measure,
                        sets,
                    })),
                },
            }),
        onSuccess: (_workout, { finish, date }) => {
            if (finish || date) {
                return queryClient.invalidateQueries({ queryKey: ['workouts'] });
            }
        },
    });
}

export function useDeleteWorkout() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: number) => api(`/api/workouts/${id}`, { method: 'DELETE' }),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workouts'] }),
    });
}
