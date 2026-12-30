<?php

namespace App\Http\Controllers\Api;

use App\Enums\ItemStatus;
use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Habit;
use App\Models\ImportantDate;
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
    private const SETTINGS = [
        'full_days_target' => 3,
        'workouts_target' => 4,
        // The most pull-ups to reach in one set, and the day to reach it by.
        'pull_ups_target' => 20,
        'pull_ups_by' => '2027-12-31',
    ];

    /** Every habit with the days it was done. */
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
                ...$habit->only(['id', 'title', 'routine', 'target_per_week', 'icon', 'color']),
                'active_from' => $habit->active_from->toDateString(),
                'active_to' => $habit->active_to?->toDateString(),
                'done' => $habit->checks->map(fn ($check) => $check->date->toDateString()),
            ]);

        return response()->json(['habits' => $habits]);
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

    /**
     * The wedding checklist: every Wedding item the household has, at every
     * level, and the wedding day (the last Wedding important date). Unlike the
     * other reports this one is shared, as the wedding is.
     */
    public function wedding(Request $request): JsonResponse
    {
        $category = Category::where('slug', 'wedding')->first();

        if ($category === null) {
            return response()->json(['category_id' => null, 'date' => null, 'items' => []]);
        }

        $items = Item::where('category_id', $category->id)
            ->where('status', '!=', ItemStatus::Dropped)
            // Another person's routine tasks stay private, as everywhere else.
            ->where(fn ($q) => $q
                ->whereNull('routine')
                ->orWhereNull('assignee_user_id')
                ->orWhere('assignee_user_id', $request->user()->id))
            ->orderBy('due_date')
            ->orderBy('sort')
            ->orderBy('id')
            ->get();

        $day = ImportantDate::where('category_id', $category->id)
            ->where('repeats_yearly', false)
            ->orderByDesc('date')
            ->first();

        return response()->json([
            'category_id' => $category->id,
            'date' => $day?->date->toDateString(),
            'title' => $day?->title,
            'items' => $items,
        ]);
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
            'pull_ups_target' => ['integer', 'between:1,200'],
            'pull_ups_by' => ['date_format:Y-m-d'],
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
