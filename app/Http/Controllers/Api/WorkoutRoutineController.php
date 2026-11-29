<?php

namespace App\Http\Controllers\Api;

use App\Enums\WorkoutType;
use App\Http\Controllers\Controller;
use App\Models\Exercise;
use App\Models\User;
use App\Models\WorkoutRoutine;
use App\Services\WorkoutHistory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Workout routines are personal: each person only reads and writes their own. */
class WorkoutRoutineController extends Controller
{
    public function __construct(private WorkoutHistory $history) {}

    public function index(Request $request): JsonResponse
    {
        return response()->json($this->present(
            $request->user(),
            WorkoutRoutine::where('user_id', $request->user()->id)->orderBy('id')->get(),
        ));
    }

    public function store(Request $request): JsonResponse
    {
        return response()->json($this->save($request, new WorkoutRoutine(['user_id' => $request->user()->id])), 201);
    }

    public function update(Request $request, int $routine): JsonResponse
    {
        return response()->json($this->save($request, $this->find($request, $routine)));
    }

    public function destroy(Request $request, int $routine): Response
    {
        $this->find($request, $routine)->delete();

        return response()->noContent();
    }

    private function find(Request $request, int $id): WorkoutRoutine
    {
        return WorkoutRoutine::where('user_id', $request->user()->id)->findOrFail($id);
    }

    /** @return array<string, mixed> */
    private function save(Request $request, WorkoutRoutine $routine): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'type' => ['required', Rule::enum(WorkoutType::class)],
            'weekdays' => ['present', 'array'],
            'weekdays.*' => ['integer', 'between:1,7', 'distinct'],
            'slots' => ['required', 'array', 'min:1', 'max:30'],
            'slots.*.exercise_id' => ['required', 'integer', 'distinct'],
            'slots.*.sets' => ['required', 'integer', 'between:1,20'],
            'slots.*.reps' => ['required', 'integer', 'between:1,3600'],
            'slots.*.measure' => ['required', Rule::in(['reps', 'seconds'])],
            'slots.*.increment' => ['required', 'numeric', 'between:0.5,100'],
        ]);
        $ids = array_column($data['slots'], 'exercise_id');

        if (Exercise::visibleTo($request->user())->whereIn('id', $ids)->count() !== count($ids)) {
            throw ValidationException::withMessages(['slots' => 'One of these exercises doesn’t exist.']);
        }

        DB::transaction(function () use ($routine, $data) {
            sort($data['weekdays']);
            $routine->fill(collect($data)->except('slots')->all())->save();
            $routine->slots()->delete();

            foreach (array_values($data['slots']) as $sort => $slot) {
                $routine->slots()->create([
                    ...collect($slot)->only(['exercise_id', 'sets', 'reps', 'measure', 'increment'])->all(),
                    'sort' => $sort,
                ]);
            }
        });

        return $this->present($request->user(), collect([$routine->refresh()]))[0];
    }

    /**
     * Each routine with its exercises and what was lifted last time.
     *
     * @param  Collection<int, WorkoutRoutine>  $routines
     * @return list<array<string, mixed>>
     */
    private function present(User $user, Collection $routines): array
    {
        $routines->each(fn (WorkoutRoutine $routine) => $routine->load('slots.exercise'));
        $last = $this->history->last(
            $user->id,
            $routines->flatMap(fn ($routine) => $routine->slots->pluck('exercise_id'))->unique()->values()->all(),
        );

        return $routines->map(fn (WorkoutRoutine $routine) => [
            ...$routine->only(['id', 'name', 'type', 'weekdays']),
            'slots' => $routine->slots->map(fn ($slot) => [
                ...$slot->toArray(),
                'last' => $last[$slot->exercise_id] ?? null,
            ])->all(),
        ])->values()->all();
    }
}
