<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PullUpEntry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * The most pull-ups done in a single set each day. Personal, like weight. The
 * goal is one of the report settings (`ReportController`).
 */
class PullUpController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        return response()->json(
            PullUpEntry::where('user_id', $request->user()->id)->orderBy('date')->get(),
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'reps' => ['required', 'integer', 'between:0,200'],
        ]);

        // One entry per day; logging again replaces it.
        $entry = PullUpEntry::where('user_id', $request->user()->id)
            ->whereDate('date', $data['date'])
            ->first() ?? new PullUpEntry(['user_id' => $request->user()->id, 'date' => $data['date']]);

        $entry->fill(['reps' => $data['reps']])->save();

        return response()->json($entry->refresh());
    }

    public function destroy(Request $request, int $entry): Response
    {
        PullUpEntry::where('user_id', $request->user()->id)->findOrFail($entry)->delete();

        return response()->noContent();
    }
}
