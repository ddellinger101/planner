<?php

namespace App\Services;

use App\Enums\ItemStatus;
use App\Enums\Scope;
use App\Models\Item;
use App\Models\User;
use App\Support\Period;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;

/**
 * Goals to meet again and again: a book club every month of the year, a
 * clean every quarter. The goal itself stays in its own period and holds
 * `repeats_every`; each smaller period gets an ordinary goal pointing back at
 * it, which is then checked off, moved or dropped like any other.
 */
class GoalRepeater
{
    /** How often a goal of each length can repeat. */
    private const CHOICES = [
        'year' => ['quarter', 'month'],
        'quarter' => ['month', 'week'],
        'month' => ['week'],
    ];

    public static function validate(Scope $scope, ?string $every): void
    {
        if ($every !== null && ! in_array($every, self::CHOICES[$scope->value] ?? [], true)) {
            throw ValidationException::withMessages([
                'repeats_every' => "A {$scope->value} goal can't repeat every {$every}.",
            ]);
        }
    }

    /** Give every period that isn't over its copy, unless it already has this goal. */
    public function lay(Item $goal, User $user): void
    {
        if ($goal->repeats_every === null || $goal->status !== ItemStatus::Open) {
            return;
        }

        $today = Period::today(Scope::Day, $user->timezone)->start;

        foreach ($this->periodsWithin(Period::parse($goal->period_key), Scope::from($goal->repeats_every)) as $period) {
            if ($period->end()->lt($today)) {
                continue;
            }

            $existing = Item::sameGoalIn($period->key(), $goal->title, $goal->assignee_user_id);

            if ($existing !== null) {
                $existing->absorb(['parent_item_id' => $goal->id]);

                continue;
            }

            Item::create([
                ...$goal->only(['household_id', 'title', 'category_id', 'assignee_user_id']),
                'scope' => $period->scope,
                'period_key' => $period->key(),
                'parent_item_id' => $goal->id,
                'created_by' => $user->id,
            ]);
        }
    }

    /** Take away the copies still to come. Finished ones, and those from periods now over, stay. */
    public function clear(Item $goal, ?string $every, User $user): void
    {
        if ($every === null) {
            return;
        }

        $today = Period::today(Scope::Day, $user->timezone)->start;

        $this->openCopies($goal, $every)->get()
            ->reject(fn (Item $copy) => Period::parse($copy->period_key)->end()->lt($today))
            ->each(fn (Item $copy) => $copy->delete());
    }

    /**
     * Bring the copies in line after the goal was edited.
     *
     * @param  array<string, mixed>  $before  the goal's attributes before the edit
     */
    public function follow(Item $goal, array $before, User $user): void
    {
        $every = $before['repeats_every'] ?? null;
        $dropped = $goal->status === ItemStatus::Dropped;

        if ($every !== $goal->repeats_every || $before['period_key'] !== $goal->period_key || $dropped) {
            $this->clear($goal, $every, $user);
            $this->lay($goal, $user);

            return;
        }

        $changes = array_filter(
            $goal->only(['title', 'category_id', 'assignee_user_id']),
            fn ($value, $field) => $value !== $before[$field],
            ARRAY_FILTER_USE_BOTH,
        );

        if ($every !== null && $changes !== []) {
            $this->openCopies($goal, $every)->where('title', $before['title'])->get()
                ->each(fn (Item $copy) => $copy->update($changes));
        }
    }

    private function openCopies(Item $goal, string $every): Builder
    {
        return Item::query()
            ->where('parent_item_id', $goal->id)
            ->where('scope', $every)
            ->where('status', ItemStatus::Open);
    }

    /** @return list<Period> */
    private function periodsWithin(Period $period, Scope $scope): array
    {
        return collect($period->children())
            ->flatMap(fn (Period $child) => $child->scope === $scope ? [$child] : $this->periodsWithin($child, $scope))
            ->all();
    }
}
