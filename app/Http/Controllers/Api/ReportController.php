<?php

namespace App\Http\Controllers\Api;

use App\Enums\ItemStatus;
use App\Enums\Scope;
use App\Http\Controllers\Controller;
use App\Models\Habit;
use App\Models\Item;
use App\Models\Workout;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The raw record behind the Reports page. Reports are personal, and the
 * arithmetic is done in the browser (`resources/js/lib/reports.ts`), so
 * changing a graph's view doesn't ask the server again.
 */
class ReportController extends Controller
{
    private const SETTINGS = ['full_days_target' => 3, 'workouts_target' => 4, 'every_habit' => true];

    /** Every habit with the days it was done, and each day's routine tasks. */
    public function routines(Request $request): JsonResponse
    {
        [$from, $to] = $this->range($request);
        $user = $request->user();

        $habits = Habit::where('user_id', $user->id)
            ->whereDate('active_from', '<=', $to)
            ->when($from, fn ($q) => $q->where(fn ($q) => $q->whereNull('active_to')->orWhereDate('active_to', '>=', $from)))
            ->with(['checks' => fn ($q) => $q
                ->where('done', true)
                ->when($from, fn ($q) => $q->whereDate('date', '>=', $from))
                ->whereDate('date', '<=', $to)
                ->orderBy('date')])
            ->orderBy('sort')
            ->orderBy('id')
            ->get()
            ->map(fn (Habit $habit) => [
                ...$habit->only(['id', 'title', 'routine', 'target_per_week']),
                'active_from' => $habit->active_from->toDateString(),
                'active_to' => $habit->active_to?->toDateString(),
                'done' => $habit->checks->map(fn ($check) => $check->date->toDateString()),
            ]);

        $tasks = Item::where('scope', Scope::Day)
            ->whereNotNull('routine')
            ->where('status', '!=', ItemStatus::Dropped)
            ->where(fn ($q) => $q->whereNull('assignee_user_id')->orWhere('assignee_user_id', $user->id))
            ->when($from, fn ($q) => $q->whereDate('due_date', '>=', $from))
            ->whereDate('due_date', '<=', $to)
            ->groupBy('due_date', 'routine')
            ->orderBy('due_date')
            ->selectRaw('due_date, routine, count(*) as total, sum(case when status = ? then 1 else 0 end) as done', [ItemStatus::Done->value])
            ->toBase()
            ->get()
            ->map(fn ($row) => [
                'date' => substr($row->due_date, 0, 10),
                'routine' => $row->routine,
                'total' => (int) $row->total,
                'done' => (int) $row->done,
            ]);

        return response()->json(['habits' => $habits, 'tasks' => $tasks]);
    }

    /** Every finished workout, with the sets done in it. */
    public function workouts(Request $request): JsonResponse
    {
        [$from, $to] = $this->range($request);

        return response()->json(Workout::where('user_id', $request->user()->id)
            ->whereNotNull('finished_at')
            ->when($from, fn ($q) => $q->whereDate('date', '>=', $from))
            ->whereDate('date', '<=', $to)
            ->with('sets.exercise:id,name,muscle')
            ->orderBy('date')
            ->orderBy('id')
            ->get()
            ->map(fn (Workout $workout) => [
                'id' => $workout->id,
                'date' => $workout->date->toDateString(),
                'name' => $workout->name,
                'type' => $workout->type,
                'minutes' => $workout->minutes(),
                'sets' => $workout->sets->map(fn ($set) => [
                    'exercise_id' => $set->exercise_id,
                    'name' => $set->exercise->name,
                    'muscle' => $set->exercise->muscle,
                    ...$set->only(['weight', 'reps', 'measure']),
                ]),
            ]));
    }

    public function settings(Request $request): JsonResponse
    {
        return response()->json([...self::SETTINGS, ...($request->user()->report_settings ?? [])]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $changes = $request->validate([
            'full_days_target' => ['integer', 'between:1,7'],
            'workouts_target' => ['integer', 'between:1,14'],
            'every_habit' => ['boolean'],
        ]);
        $user = $request->user();
        $user->report_settings = [...($user->report_settings ?? []), ...$changes];
        $user->save();

        return $this->settings($request);
    }

    /** @return array{string|null, string} */
    private function range(Request $request): array
    {
        $range = $request->validate([
            'from' => ['date_format:Y-m-d', 'before_or_equal:to'],
            'to' => ['required', 'date_format:Y-m-d'],
        ]);

        return [$range['from'] ?? null, $range['to']];
    }
}
