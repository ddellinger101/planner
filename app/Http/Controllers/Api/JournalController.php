<?php

namespace App\Http\Controllers\Api;

use App\Enums\JournalType;
use App\Http\Controllers\Controller;
use App\Models\JournalEntry;
use App\Rules\PeriodKey;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

class JournalController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $key = $request->validate(['period_key' => ['required', new PeriodKey]])['period_key'];

        $entries = JournalEntry::where('user_id', $request->user()->id)
            ->where('period_key', $key)
            ->get()
            ->map(fn (JournalEntry $entry) => $entry->only(['type', 'body', 'minutes', 'period_key']));

        return response()->json($entries->values());
    }

    public function update(Request $request, string $periodKey, string $type): JsonResponse
    {
        Validator::make(['period_key' => $periodKey, 'type' => $type], [
            'period_key' => [new PeriodKey],
            'type' => [Rule::enum(JournalType::class)],
        ])->validate();

        $data = $request->validate([
            'body' => ['nullable', 'string', 'max:5000'],
            'minutes' => ['nullable', 'integer', 'between:0,1440'],
        ]);

        $identity = ['user_id' => $request->user()->id, 'period_key' => $periodKey, 'type' => $type];

        // Clearing an entry removes it.
        if (blank($data['body'] ?? null) && blank($data['minutes'] ?? null)) {
            JournalEntry::where($identity)->delete();

            return response()->json(null);
        }

        $entry = JournalEntry::updateOrCreate($identity, [
            'body' => $data['body'] ?? null,
            'minutes' => $data['minutes'] ?? null,
        ]);

        return response()->json($entry->only(['type', 'body', 'minutes', 'period_key']));
    }
}
