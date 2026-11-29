<?php

namespace App\Http\Controllers\Api;

use App\Enums\WorkoutType;
use App\Http\Controllers\Controller;
use App\Models\Exercise;
use App\Models\User;
use App\Models\WorkoutSet;
use App\Services\WorkoutHistory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ExerciseController extends Controller
{
    private const PAGE = 30;

    public function __construct(private WorkoutHistory $history) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'type' => ['nullable', Rule::enum(WorkoutType::class)],
            'muscle' => ['nullable', 'string', 'max:40'],
            'equipment' => ['nullable', 'string', 'max:40'],
            'page' => ['integer', 'between:1,100'],
        ]);
        $muscles = isset($filters['type']) ? WorkoutType::from($filters['type'])->muscles() : [];
        // Every word has to appear, in any order: "press dumbbell" finds "Dumbbell Bench Press".
        $words = preg_split('/\s+/', $filters['q'] ?? '', flags: PREG_SPLIT_NO_EMPTY);

        $found = Exercise::visibleTo($request->user())
            ->when($muscles, fn ($q) => $q->whereIn('muscle', $muscles))
            ->when($filters['muscle'] ?? null, fn ($q, $muscle) => $q->where('muscle', $muscle))
            ->when($filters['equipment'] ?? null, fn ($q, $equipment) => $q->where('equipment', $equipment))
            ->tap(fn ($q) => collect($words)->each(fn ($word) => $q->where('name', 'like', "%{$word}%")))
            ->orderBy('name')
            ->orderBy('id')
            ->paginate(self::PAGE, page: $filters['page'] ?? 1);

        return response()->json(['total' => $found->total(), 'exercises' => $found->items()]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'muscle' => ['required', 'string', 'max:40', Rule::exists('exercises', 'muscle')],
            'equipment' => ['nullable', 'string', 'max:40'],
        ]);

        return response()->json(Exercise::create([
            ...$data,
            'household_id' => $request->user()->household_id,
            'source' => 'custom',
            'source_id' => (string) Str::uuid(),
            'category' => 'strength',
        ])->refresh(), 201);
    }

    /**
     * Others that train the same muscle, what hasn't been done for longest
     * first, so a swap brings something fresh.
     */
    public function alternatives(Request $request, int $exercise): JsonResponse
    {
        $except = $request->validate([
            'except' => ['array', 'max:50'],
            'except.*' => ['integer'],
        ])['except'] ?? [];
        $user = $request->user();
        $original = Exercise::visibleTo($user)->findOrFail($exercise);

        $pool = Exercise::visibleTo($user)->forLifting()
            ->where('muscle', $original->muscle)
            ->whereNotIn('id', [...$except, $original->id])
            ->get();
        $picked = $this->freshest($pool, $user, $original)->take(8)->values();
        $last = $this->history->last($user->id, $picked->pluck('id')->all());

        return response()->json($picked->map(fn (Exercise $one) => [
            'exercise' => $one,
            'last' => $last[$one->id] ?? null,
        ]));
    }

    /** A set of exercises to start a routine from, one per slot of the type's template. */
    public function suggest(Request $request): JsonResponse
    {
        $type = WorkoutType::from($request->validate(['type' => ['required', Rule::enum(WorkoutType::class)]])['type']);
        $user = $request->user();
        $chosen = collect();

        foreach ($type->template() as $slot => $muscle) {
            $pool = Exercise::visibleTo($user)->forLifting()
                ->where('muscle', $muscle)
                ->where(fn ($q) => $q->whereNull('level')->orWhere('level', '!=', 'expert'))
                ->when($muscle === 'shoulders', fn ($q) => $q->where('force', 'push'))
                ->whereNotIn('id', $chosen->pluck('id'))
                ->get();
            // Big lifts open the session; the rest can be anything.
            $compound = $pool->where('mechanic', 'compound');
            $pick = $this->freshest($slot < 2 && $compound->isNotEmpty() ? $compound : $pool, $user)->first();

            if ($pick) {
                $chosen->push($pick);
            }
        }

        return response()->json($chosen->values());
    }

    /**
     * @param  Collection<int, Exercise>  $pool
     * @return Collection<int, Exercise>
     */
    private function freshest(Collection $pool, User $user, ?Exercise $like = null): Collection
    {
        $lastDone = WorkoutSet::query()
            ->join('workouts', 'workouts.id', '=', 'workout_sets.workout_id')
            ->where('workouts.user_id', $user->id)
            ->whereIn('workout_sets.exercise_id', $pool->pluck('id'))
            ->groupBy('workout_sets.exercise_id')
            ->selectRaw('workout_sets.exercise_id, max(workouts.date) as last_date')
            ->pluck('last_date', 'exercise_id');

        // The same kind of movement first, so a press is swapped for a press.
        $unlike = fn (Exercise $one) => $like
            ? (int) ($one->mechanic !== $like->mechanic) + (int) ($one->force !== $like->force)
            : 0;

        return $pool->shuffle()->sortBy([
            fn (Exercise $a, Exercise $b) => $unlike($a) <=> $unlike($b),
            fn (Exercise $a, Exercise $b) => ($lastDone[$a->id] ?? '') <=> ($lastDone[$b->id] ?? ''),
        ]);
    }
}
