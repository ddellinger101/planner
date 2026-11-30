<?php

namespace App\Http\Controllers\Api;

use App\Enums\ItemStatus;
use App\Enums\WorkoutType;
use App\Http\Controllers\Controller;
use App\Models\Exercise;
use App\Models\Item;
use App\Models\User;
use App\Models\Workout;
use App\Models\WorkoutRoutine;
use App\Services\WorkoutHistory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Workouts are personal: each person only reads and writes their own. */
class WorkoutController extends Controller
{
    public function __construct(private WorkoutHistory $history) {}

    /** The workout under way, if any, and the latest finished ones. */
    public function index(Request $request): JsonResponse
    {
        $mine = fn () => Workout::where('user_id', $request->user()->id);

        return response()->json([
            'active' => $mine()->whereNull('finished_at')->latest('id')->first(),
            'recent' => $mine()->whereNotNull('finished_at')
                ->with('sets')
                ->orderByDesc('date')->orderByDesc('id')->limit(20)->get()
                ->map(fn (Workout $workout) => [
                    ...$workout->withoutRelations()->toArray(),
                    'minutes' => $workout->minutes(),
                    'sets_count' => $workout->sets->count(),
                    'exercise_count' => $workout->sets->unique('position')->count(),
                ]),
        ]);
    }

    public function show(Request $request, int $workout): JsonResponse
    {
        return response()->json($this->present($request->user(), $this->find($request, $workout)));
    }

    /**
     * Start a workout from a routine, each exercise opening with the weights
     * used last time. `slots` says what is different today: exercises swapped
     * in, and how many pounds to go up by.
     */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'routine_id' => ['nullable', 'integer', Rule::exists('workout_routines', 'id')->where('user_id', $user->id)],
            'date' => ['required', 'date_format:Y-m-d'],
            'slots' => ['array'],
            'slots.*.id' => ['required', 'integer', 'distinct'],
            'slots.*.exercise_id' => ['required', 'integer'],
            'slots.*.increase' => ['required', 'numeric', 'between:0,100'],
        ]);

        $routine = isset($data['routine_id']) ? WorkoutRoutine::with('slots')->find($data['routine_id']) : null;
        $today = collect($data['slots'] ?? [])->keyBy('id');
        $exercises = ($routine?->slots->toBase() ?? collect())->map(fn ($slot) => [
            'slot' => $slot,
            'exercise_id' => (int) ($today[$slot->id]['exercise_id'] ?? $slot->exercise_id),
            'increase' => (float) ($today[$slot->id]['increase'] ?? 0),
        ]);
        $this->checkExercises($user, $exercises->pluck('exercise_id'));
        $last = $this->history->last($user->id, $exercises->pluck('exercise_id')->all());

        $workout = DB::transaction(function () use ($user, $data, $routine, $exercises, $last) {
            // Locks the person's row, so two taps can't start two workouts.
            User::whereKey($user->id)->lockForUpdate()->first();
            abort_if(
                Workout::where('user_id', $user->id)->whereNull('finished_at')->exists(),
                409, 'A workout is already under way.',
            );

            $workout = Workout::create([
                'user_id' => $user->id,
                'workout_routine_id' => $routine?->id,
                'name' => $routine->name ?? 'Workout',
                'type' => $routine->type ?? WorkoutType::Other,
                'date' => $data['date'],
                'started_at' => now(),
            ]);

            foreach ($exercises->values() as $position => $one) {
                $slot = $one['slot'];
                $opening = $this->history->opening(
                    $slot->sets, $slot->reps, $slot->measure, $last[$one['exercise_id']] ?? null, $one['increase'],
                );

                foreach ($opening as $number => $set) {
                    $workout->sets()->create([
                        ...$set, 'exercise_id' => $one['exercise_id'], 'position' => $position, 'number' => $number,
                    ]);
                }
            }

            return $workout;
        });

        return response()->json($this->present($user, $workout->refresh()), 201);
    }

    /** Save a workout as it stands; finishing keeps only the sets that were done. */
    public function update(Request $request, int $workout): JsonResponse
    {
        $user = $request->user();
        $workout = $this->find($request, $workout);
        $data = $request->validate([
            'date' => ['date_format:Y-m-d'],
            'finish' => ['boolean'],
            'exercises' => ['present', 'array', 'max:40'],
            'exercises.*.exercise_id' => ['required', 'integer'],
            'exercises.*.measure' => ['required', Rule::in(['reps', 'seconds'])],
            'exercises.*.sets' => ['required', 'array', 'min:1', 'max:30'],
            'exercises.*.sets.*.weight' => ['nullable', 'numeric', 'between:0,9999'],
            'exercises.*.sets.*.reps' => ['nullable', 'integer', 'between:0,3600'],
            'exercises.*.sets.*.done' => ['required', 'boolean'],
        ]);
        $this->checkExercises($user, collect($data['exercises'])->pluck('exercise_id'));
        $finished = $workout->finished_at !== null || ($data['finish'] ?? false);

        DB::transaction(function () use ($workout, $data, $finished) {
            $rows = [];

            foreach (array_values($data['exercises']) as $position => $one) {
                foreach (array_values($one['sets']) as $number => $set) {
                    if ($finished && ! $set['done']) {
                        continue;
                    }

                    $rows[] = [
                        'workout_id' => $workout->id,
                        'exercise_id' => $one['exercise_id'],
                        'position' => $position,
                        'number' => $number,
                        'weight' => $set['weight'] ?? null,
                        'reps' => $set['reps'] ?? null,
                        'measure' => $one['measure'],
                        'done' => $set['done'],
                    ];
                }
            }

            if ($finished && $rows === []) {
                throw ValidationException::withMessages(['exercises' => 'Check off at least one set first.']);
            }

            $workout->sets()->delete();
            $workout->sets()->insert($rows);
            $workout->fill([
                'date' => $data['date'] ?? $workout->date,
                'finished_at' => $finished ? ($workout->finished_at ?? now()) : null,
            ])->save();
        });

        $workout->refresh();

        // The task that put it on the day is done too.
        if ($finished && $workout->workout_routine_id !== null) {
            Item::where('workout_routine_id', $workout->workout_routine_id)
                ->where('assignee_user_id', $user->id)
                ->where('status', ItemStatus::Open)
                ->where('period_key', $workout->date->toDateString())
                ->get()
                ->each(fn (Item $item) => $item->update(['status' => ItemStatus::Done]));
        }

        return response()->json($this->present($user, $workout));
    }

    public function destroy(Request $request, int $workout): Response
    {
        $this->find($request, $workout)->delete();

        return response()->noContent();
    }

    private function find(Request $request, int $id): Workout
    {
        return Workout::where('user_id', $request->user()->id)->findOrFail($id);
    }

    /** @param  Collection<int, int>  $ids */
    private function checkExercises(User $user, Collection $ids): void
    {
        $ids = $ids->unique();

        if (Exercise::visibleTo($user)->whereIn('id', $ids)->count() !== $ids->count()) {
            throw ValidationException::withMessages(['exercises' => 'One of these exercises doesn’t exist.']);
        }
    }

    /** @return array<string, mixed> */
    private function present(User $user, Workout $workout): array
    {
        $workout->load('sets.exercise');
        // "Last time" only means something while this workout is under way.
        $last = $workout->finished_at
            ? []
            : $this->history->last($user->id, $workout->sets->pluck('exercise_id')->unique()->values()->all());

        return [
            ...$workout->withoutRelations()->toArray(),
            'minutes' => $workout->minutes(),
            'exercises' => $workout->sets->toBase()->groupBy('position')->map(fn (Collection $sets) => [
                'exercise' => $sets->first()->exercise,
                'measure' => $sets->first()->measure,
                'last' => $last[$sets->first()->exercise_id] ?? null,
                'sets' => $sets->map(fn ($set) => $set->only(['weight', 'reps', 'done']))->values(),
            ])->values(),
        ];
    }
}
