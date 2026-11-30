<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Reminder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Reminders are personal, even on a shared task: each person chooses their own. */
class ReminderController extends Controller
{
    /** The choices made for a day's tasks and events. */
    public function index(Request $request): JsonResponse
    {
        $date = $request->validate(['date' => ['required', 'date_format:Y-m-d']])['date'];

        return response()->json(
            Reminder::where('user_id', $request->user()->id)
                // A task's reminder goes where the task goes.
                ->where(fn ($q) => $q->whereDate('date', $date)
                    ->orWhereIn('item_id', fn ($q) => $q->select('id')->from('items')->whereDate('due_date', $date)))
                ->get(),
        );
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();
        $ours = fn (string $table) => Rule::exists($table, 'id')
            ->where('household_id', $user->household_id)->whereNull('deleted_at');

        $data = $request->validate([
            'item_id' => ['required_without:event_id', 'prohibits:event_id', 'integer', $ours('items')],
            'event_id' => ['integer', $ours('events')],
            'date' => ['required', 'date_format:Y-m-d'],
            // "default" forgets the choice.
            'mode' => ['required', Rule::in(['default', 'off', 'before', 'at'])],
            'minutes' => ['required_if:mode,before', 'nullable', 'integer', 'between:0,1440'],
            'time' => ['required_if:mode,at', 'nullable', 'date_format:H:i'],
        ]);

        $key = ['user_id' => $user->id, 'item_id' => $data['item_id'] ?? null, 'event_id' => $data['event_id'] ?? null];

        if ($data['mode'] === 'default') {
            Reminder::where($key)->delete();

            return response()->json(null);
        }

        return response()->json(Reminder::updateOrCreate($key, [
            'date' => $data['date'],
            'mode' => $data['mode'],
            'minutes' => $data['mode'] === 'before' ? $data['minutes'] : null,
            'time' => $data['mode'] === 'at' ? $data['time'] : null,
        ]));
    }
}
