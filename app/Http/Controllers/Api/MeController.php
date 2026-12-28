<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Household;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class MeController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'user' => $user->only([
                'id', 'name', 'email', 'avatar_url', 'color', 'timezone', 'day_start_hour', 'day_end_hour', 'theme', 'palette', 'background', 'background_photo',
                'routines_enabled',
            ]),
            'household' => [
                'id' => $user->household_id,
                'name' => $user->household->name,
                'hidden_categories' => $user->household->hidden_categories ?? [],
                'members' => $user->household->users()
                    ->orderBy('id')
                    ->get(['id', 'name', 'avatar_url', 'color']),
            ],
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'name' => ['string', 'min:1', 'max:60'],
            'color' => ['hex_color'],
            'timezone' => ['timezone:all'],
            'theme' => [Rule::in(User::THEMES)],
            'routines_enabled' => ['boolean'],
            'palette' => [Rule::in(User::PALETTES)],
            // Their own photo can only be chosen once there is one.
            'background' => [Rule::in($user->background_photo ? User::BACKGROUNDS : array_diff(User::BACKGROUNDS, ['photo']))],
            'day_start_hour' => ['integer', 'between:0,22'],
            // 24 means the timeline runs to midnight.
            'day_end_hour' => ['integer', 'between:1,24'],
        ]);

        $start = $data['day_start_hour'] ?? $user->day_start_hour;
        $end = $data['day_end_hour'] ?? $user->day_end_hour;

        abort_if($end <= $start, 422, 'The day must end after it starts.');

        $user->update($data);

        return $this->show($request);
    }

    /** The categories in use; `all=1` adds the ones turned off. */
    public function categories(Request $request): JsonResponse
    {
        $all = $request->validate(['all' => ['boolean']])['all'] ?? false;

        return response()->json(
            Category::orderBy('sort')
                ->when(! $all, fn ($q) => $q->whereNotIn('id', $request->user()->household->hiddenCategoryIds()))
                ->get(),
        );
    }

    /** Turn an optional section on or off, for the whole household. */
    public function updateCategory(Request $request, Category $category): JsonResponse
    {
        abort_unless(in_array($category->slug, Category::OPTIONAL, true), 422, 'This section is always on.');

        $shown = $request->validate(['shown' => ['required', 'boolean']])['shown'];

        // Locked, so two sections switched at once both stick.
        DB::transaction(function () use ($request, $category, $shown) {
            $household = Household::lockForUpdate()->find($request->user()->household_id);
            $hidden = array_diff($household->hidden_categories ?? [], [$category->slug]);

            $household->update(['hidden_categories' => array_values($shown ? $hidden : [...$hidden, $category->slug])]);
        });

        $request->user()->unsetRelation('household');

        return $this->show($request);
    }
}
