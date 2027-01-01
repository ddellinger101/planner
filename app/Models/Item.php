<?php

namespace App\Models;

use App\Enums\ItemSource;
use App\Enums\ItemStatus;
use App\Enums\Routine;
use App\Enums\Scope;
use App\Enums\SyncState;
use App\Jobs\PushItemToGoogle;
use App\Models\Concerns\BelongsToHousehold;
use App\Models\Concerns\HasHideableCategory;
use App\Services\Google\TaskSync;
use App\Services\RewardEvaluator;
use Database\Factories\ItemFactory;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\Auth;

class Item extends Model
{
    /** @use HasFactory<ItemFactory> */
    use BelongsToHousehold, HasFactory, HasHideableCategory, SoftDeletes;

    protected $guarded = [];

    /** Set while saving a change that should be sent to Google once it is stored. */
    public bool $pushAfterSave = false;

    /** The fields a Google task mirrors. */
    private const SYNCED_FIELDS = [
        'title', 'notes', 'period_key', 'due_date', 'due_time', 'starred', 'status', 'category_id', 'assignee_user_id',
    ];

    protected $attributes = [
        'status' => 'open',
        'starred' => false,
        'source' => 'app',
        'sync_state' => 'clean',
        'sort' => 0,
    ];

    protected function casts(): array
    {
        return [
            'scope' => Scope::class,
            'status' => ItemStatus::class,
            'routine' => Routine::class,
            'source' => ItemSource::class,
            'sync_state' => SyncState::class,
            'due_date' => 'date:Y-m-d',
            'recurrence_date' => 'date:Y-m-d',
            'starred' => 'boolean',
            'times_carried' => 'integer',
            'completed_at' => 'datetime',
            'google_updated_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        // completed_at follows status, whoever changes it.
        static::saving(function (Item $item) {
            if ($item->isDirty('status')) {
                $item->completed_at = $item->status === ItemStatus::Done
                    ? ($item->completed_at ?? now())
                    : null;
            }

            // Reworded is a fresh start: the count is what asks for a rewording.
            if ($item->exists && $item->isDirty('title')) {
                $item->times_carried = 0;
            }

            // A change Google should hear about, unless it came from Google.
            if (
                $item->scope === Scope::Day
                && ! TaskSync::isApplyingRemote()
                && $item->isDirty(self::SYNCED_FIELDS)
                && TaskSync::accountFor($item)?->canSyncTasks()
            ) {
                $item->sync_state = SyncState::Dirty;
                $item->pushAfterSave = true;
            }
        });

        static::saved(function (Item $item) {
            // A task finishing, reopening or going away can earn a reward.
            if ($item->wasChanged('status')) {
                app(RewardEvaluator::class)->evaluateForItem($item);
            }

            if ($item->pushAfterSave) {
                $item->pushAfterSave = false;
                PushItemToGoogle::dispatch($item->id)->afterCommit();
            }
        });

        static::deleted(function (Item $item) {
            app(RewardEvaluator::class)->evaluateForItem($item);

            // A soft delete skips the saving hook, so flag it for Google here.
            if ($item->google_task_id !== null && ! TaskSync::isApplyingRemote()) {
                $item->newQueryWithoutScopes()->whereKey($item->id)->update(['sync_state' => SyncState::Dirty]);
                PushItemToGoogle::dispatch($item->id)->afterCommit();
            }
        });
    }

    /** Always HH:MM; MySQL returns TIME columns with seconds. */
    protected function dueTime(): Attribute
    {
        return Attribute::get(fn (?string $value) => $value === null ? null : substr($value, 0, 5));
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_user_id');
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_item_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_item_id');
    }

    /**
     * For withCount(): the copies of a goal in smaller periods, and how many are done.
     *
     * @return array<string, \Closure>
     */
    public static function copyCounts(): array
    {
        return [
            'children as copies_total' => fn ($q) => $q->where('status', '!=', ItemStatus::Dropped),
            'children as copies_done' => fn ($q) => $q->where('status', ItemStatus::Done),
        ];
    }

    public function carriedFrom(): BelongsTo
    {
        return $this->belongsTo(self::class, 'carried_from_item_id');
    }

    /**
     * The goal already in a period under the same title, ignoring case and
     * punctuation, if any. Each person's goals are their own, so one of theirs
     * is not the same goal as one of someone else's. See sameGoal.ts for the
     * twin of this comparison. One in a section that is turned off doesn't count:
     * the new goal would disappear into it.
     */
    public static function sameGoalIn(string $periodKey, string $title, ?int $assigneeId): ?self
    {
        $key = self::titleKey($title);

        return self::where('period_key', $periodKey)
            ->inShownCategories(Auth::user()?->household)
            ->where('status', '!=', ItemStatus::Dropped)
            ->when($assigneeId !== null, fn ($q) => $q->where(fn ($q) => $q
                ->whereNull('assignee_user_id')
                ->orWhere('assignee_user_id', $assigneeId)))
            ->orderBy('id')
            ->get()
            ->first(fn (self $item) => self::titleKey($item->title) === $key);
    }

    private static function titleKey(string $title): string
    {
        return trim(preg_replace('/[^\p{L}\p{N}]+/u', ' ', mb_strtolower($title)));
    }

    /**
     * Pick up what a goal brings when it turns out to be one already here,
     * rather than copying it in next to itself.
     *
     * @param  array{parent_item_id?: int|null, carried_from_item_id?: int|null, starred?: bool, times_carried?: int, repeats_every?: string|null}  $from
     */
    public function absorb(array $from): self
    {
        $this->parent_item_id ??= $from['parent_item_id'] ?? null;
        $this->carried_from_item_id ??= $from['carried_from_item_id'] ?? null;
        $this->repeats_every = $from['repeats_every'] ?? $this->repeats_every;
        $this->starred = $this->starred || ($from['starred'] ?? false);
        $this->times_carried = max($this->times_carried ?? 0, $from['times_carried'] ?? 0);
        $this->save();

        return $this;
    }

    /**
     * The goal this one serves as it stands now: when the goal it was pulled
     * from has since been carried forward, that's the latest copy.
     */
    public function currentParentId(): ?int
    {
        $id = $this->parent_item_id;

        while ($id !== null && ($next = self::where('carried_from_item_id', $id)->value('id')) !== null) {
            $id = $next;
        }

        return $id;
    }
}
