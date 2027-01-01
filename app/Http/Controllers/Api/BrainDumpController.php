<?php

namespace App\Http\Controllers\Api;

use App\Enums\BrainDumpBucket;
use App\Enums\ItemSource;
use App\Enums\ItemStatus;
use App\Enums\Scope;
use App\Http\Controllers\Controller;
use App\Models\BrainDumpItem;
use App\Models\Category;
use App\Models\GoogleTaskList;
use App\Models\Item;
use App\Rules\PeriodKey;
use App\Services\GoalRepeater;
use App\Services\Google\GoogleTasksService;
use App\Services\RecurrenceService;
use App\Support\Period;
use Closure;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Throwable;

class BrainDumpController extends Controller
{
    public function __construct(private RecurrenceService $recurrence, private GoalRepeater $repeater) {}

    public function index(Request $request): JsonResponse
    {
        $week = Period::today(Scope::Week, $request->user()->timezone);
        $hidden = $request->user()->household->hiddenCategoryIds();

        return response()->json([
            // Items stay on the board until they are added to the plan.
            'items' => BrainDumpItem::whereNull('assigned_item_id')
                // An undated Google task belongs to the category of its list.
                ->when($hidden !== [], fn ($q) => $q->whereDoesntHave('googleTaskList', fn ($q) => $q->whereIn('category_id', $hidden)))
                ->with('googleTaskList')
                ->orderBy('sort')
                ->orderBy('id')
                ->get(),
            'assigned_this_week' => BrainDumpItem::whereNotNull('assigned_at')
                ->where('assigned_at', '>=', $week->start->shiftTimezone($request->user()->timezone)->utc())
                ->count(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'bucket' => ['required', Rule::enum(BrainDumpBucket::class)],
            'title' => ['required', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'sort' => ['integer', 'min:0'],
        ]);

        $item = BrainDumpItem::create([...$data, 'created_by' => $request->user()->id]);

        return response()->json($item->refresh(), 201);
    }

    public function update(Request $request, BrainDumpItem $brainDumpItem): JsonResponse
    {
        $brainDumpItem->update($request->validate([
            'bucket' => [Rule::enum(BrainDumpBucket::class)],
            'title' => ['sometimes', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'sort' => ['integer', 'min:0'],
        ]));

        return response()->json($brainDumpItem->refresh());
    }

    public function destroy(Request $request, BrainDumpItem $brainDumpItem, GoogleTasksService $google): Response
    {
        // Deleting something that came from Google Tasks deletes it there too,
        // or the next poll would bring it straight back.
        $list = $brainDumpItem->google_task_id ? GoogleTaskList::find($brainDumpItem->google_task_list_id) : null;

        if ($list !== null && $list->googleAccount->canSyncTasks()) {
            try {
                $google->deleteTask($list->googleAccount, $list->google_list_id, $brainDumpItem->google_task_id);
            } catch (Throwable $e) {
                // Already gone, or Google is unreachable: the poll will settle it.
            }
        }

        $brainDumpItem->delete();

        return response()->noContent();
    }

    /** "Add to Plan": turn the brain-dump item into a planner item. */
    public function assign(Request $request, BrainDumpItem $brainDumpItem): JsonResponse
    {
        abort_if($brainDumpItem->assigned_item_id !== null, 409, 'This item is already in the plan.');

        $data = $request->validate([
            'period_key' => ['required', new PeriodKey],
            'category_id' => ['integer', Rule::exists('categories', 'id')],
            'due_time' => ['nullable', 'date_format:H:i'],
            'starred' => ['boolean'],
            'repeats_every' => ['nullable', Rule::in(['quarter', 'month', 'week'])],
            'recurrence_rule' => [
                'nullable', 'string', 'max:255',
                function (string $attribute, mixed $value, Closure $fail) {
                    if (! RecurrenceService::isValidRule($value)) {
                        $fail('The :attribute is not a valid recurrence rule.');
                    }
                },
            ],
        ]);

        $period = Period::parse($data['period_key']);
        $isDay = $period->scope === Scope::Day;

        GoalRepeater::validate($period->scope, $data['repeats_every'] ?? null);

        $item = DB::transaction(function () use ($request, $brainDumpItem, $data, $period, $isDay) {
            $item = Item::create([
                'title' => $brainDumpItem->title,
                'notes' => $brainDumpItem->notes,
                'category_id' => $data['category_id']
                    ?? $brainDumpItem->suggested_category_id
                    ?? Category::where('slug', $brainDumpItem->bucket->defaultCategorySlug())->value('id'),
                'scope' => $period->scope,
                'period_key' => $period->key(),
                'due_date' => $isDay ? $period->key() : null,
                'due_time' => $isDay ? ($data['due_time'] ?? null) : null,
                'starred' => $data['starred'] ?? false,
                // Only day tasks repeat.
                'recurrence_rule' => $isDay ? ($data['recurrence_rule'] ?? null) : null,
                'repeats_every' => $data['repeats_every'] ?? null,
                // A task that came from Google keeps its link, so planning it
                // here gives the Google task its date instead of making a second one.
                'source' => $brainDumpItem->google_task_id ? ItemSource::GoogleTasks : ItemSource::BrainDump,
                'google_task_id' => $brainDumpItem->google_task_id,
                'google_task_list_id' => $brainDumpItem->google_task_list_id,
                'google_etag' => $brainDumpItem->google_etag,
                'created_by' => $request->user()->id,
                'assignee_user_id' => $isDay ? $request->user()->id : null,
            ]);

            $brainDumpItem->update(['assigned_item_id' => $item->id, 'assigned_at' => now()]);

            if ($item->recurrence_rule) {
                $this->recurrence->start($item, $request->user());
            }

            $this->repeater->lay($item, $request->user());

            return $item;
        });

        return response()->json($item->refresh(), 201);
    }

    /** What went from the Brain Dump into a period and is still open there, wherever in it that is. */
    public function planned(Request $request): JsonResponse
    {
        $data = $request->validate(['period_key' => ['required', new PeriodKey]]);

        return response()->json($this->plannedIn(Period::parse($data['period_key']), $request));
    }

    /**
     * Start fresh: take the chosen items out of the plan and put them back in
     * the boxes they came from, as they are worded now. Open copies placed in
     * smaller periods go with them; anything finished stays.
     */
    public function takeBack(Request $request): JsonResponse
    {
        $data = $request->validate([
            'period_key' => ['required', new PeriodKey],
            'item_ids' => ['required', 'array', 'max:1000'],
            'item_ids.*' => ['integer'],
        ]);

        $items = $this->plannedIn(Period::parse($data['period_key']), $request)
            ->whereIn('id', $data['item_ids']);

        DB::transaction(function () use ($items) {
            foreach ($items as $item) {
                BrainDumpItem::where('assigned_item_id', $item->id)->update([
                    'title' => $item->title,
                    'notes' => $item->notes,
                    'category_id' => $item->category_id,
                    'assigned_item_id' => null,
                    'assigned_at' => null,
                    // Its Google task goes when the item does; planning it again makes a new one.
                    'google_task_id' => null,
                    'google_task_list_id' => null,
                    'google_etag' => null,
                ]);

                $this->deleteWithCopies($item);
            }
        });

        return response()->json(['returned' => $items->count()]);
    }

    /** @return Collection<int, Item> */
    private function plannedIn(Period $period, Request $request): Collection
    {
        $health = Category::where('slug', 'health')->value('id');

        return Item::whereIn('id', BrainDumpItem::whereNotNull('assigned_item_id')->select('assigned_item_id'))
            ->where('status', ItemStatus::Open)
            ->whereNull('routine')
            ->inShownCategories($request->user()->household)
            // Someone else's Personal items are theirs to move.
            ->where(fn ($q) => $q
                ->where('category_id', '!=', $health)
                ->orWhereNull('category_id')
                ->orWhereNull('assignee_user_id')
                ->orWhere('assignee_user_id', $request->user()->id))
            ->orderBy('id')
            ->get()
            ->filter(function (Item $item) use ($period) {
                $own = Period::parse($item->period_key);

                // A week can straddle the edge of a month, quarter or year.
                return $own->start <= $period->end() && $own->end() >= $period->start;
            })
            ->sortBy(fn (Item $item) => Period::parse($item->period_key)->start)
            ->values();
    }

    private function deleteWithCopies(Item $item): void
    {
        $item->children()->where('status', ItemStatus::Open)->get()
            ->each(fn (Item $copy) => $this->deleteWithCopies($copy));

        // All of a repeating task's days still to do go, not just its first.
        $this->recurrence->delete($item, 'all');
    }
}
