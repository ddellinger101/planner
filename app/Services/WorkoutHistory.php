<?php

namespace App\Services;

use App\Models\WorkoutSet;

/** What a person did the last time they did an exercise, in any finished workout. */
class WorkoutHistory
{
    /**
     * @param  list<int>  $exerciseIds
     * @return array<int, array{date: string, sets: list<array{weight: float|null, reps: int|null, measure: string}>}>
     */
    public function last(int $userId, array $exerciseIds): array
    {
        $rows = WorkoutSet::query()
            ->join('workouts', 'workouts.id', '=', 'workout_sets.workout_id')
            ->where('workouts.user_id', $userId)
            ->whereNotNull('workouts.finished_at')
            ->whereIn('workout_sets.exercise_id', $exerciseIds)
            ->where('workout_sets.done', true)
            ->orderByDesc('workouts.date')
            ->orderByDesc('workouts.id')
            ->orderBy('workout_sets.position')
            ->orderBy('workout_sets.number')
            ->get(['workout_sets.*', 'workouts.date as workout_date']);

        $last = [];

        foreach ($rows->groupBy('exercise_id') as $exerciseId => $sets) {
            $latest = $sets->where('workout_id', $sets->first()->workout_id);

            $last[$exerciseId] = [
                'date' => substr((string) $latest->first()->workout_date, 0, 10),
                'sets' => $latest->map(fn (WorkoutSet $set) => $set->only(['weight', 'reps', 'measure']))->values()->all(),
            ];
        }

        return $last;
    }

    /**
     * The sets to start an exercise with: what was done last time, one step
     * heavier if asked. With no weight to add to, the step is one more rep
     * (or five more seconds of a hold).
     *
     * @param  array{sets: list<array{weight: float|null, reps: int|null, measure: string}>}|null  $last
     * @return list<array{weight: float|null, reps: int|null, measure: string}>
     */
    public function opening(int $sets, int $reps, string $measure, ?array $last, float $increase): array
    {
        $previous = array_values(array_filter($last['sets'] ?? [], fn ($set) => $set['measure'] === $measure));
        $opening = [];

        for ($i = 0; $i < $sets; $i++) {
            $set = $previous[$i] ?? (end($previous) ?: ['weight' => null, 'reps' => null]);
            $weight = $set['weight'];
            $count = $set['reps'] ?? $reps;

            if ($increase > 0 && $previous !== []) {
                // Zero is bodyweight written down, not a weight to add to.
                if ($weight) {
                    $weight = min(9999, $weight + $increase);
                } else {
                    $count = min(3600, $count + ($measure === 'seconds' ? 5 : 1));
                }
            }

            $opening[] = ['weight' => $weight, 'reps' => $count, 'measure' => $measure];
        }

        return $opening;
    }
}
