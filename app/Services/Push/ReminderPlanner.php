<?php

namespace App\Services\Push;

use App\Enums\ItemStatus;
use App\Enums\RewardStatus;
use App\Enums\Scope;
use App\Models\Event;
use App\Models\Habit;
use App\Models\Item;
use App\Models\Reminder;
use App\Models\Reward;
use App\Models\User;
use App\Support\NotificationPreferences;
use App\Support\Period;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

/**
 * Works out which reminders are due and sends them. Run every minute.
 *
 * Nothing is scheduled ahead of time: each run looks at how things stand
 * now, so a task whose time is moved or that gets done simply stops (or
 * starts) qualifying. `PushNotifier::notifyOnce` keeps each one to a single
 * send.
 */
class ReminderPlanner
{
    /** How long after its moment a timed reminder may still go out, if a run was missed. */
    private const GRACE_MINUTES = 30;

    public function __construct(private PushNotifier $notifier) {}

    public function run(?CarbonImmutable $now = null): void
    {
        $now ??= CarbonImmutable::now();

        // Only people with a device to send to.
        foreach (User::whereIn('id', fn ($q) => $q->select('user_id')->from('push_subscriptions'))->get() as $user) {
            $local = $now->setTimezone($user->timezone);
            $preferences = NotificationPreferences::for($user);

            $this->tasks($user, $local, $preferences['tasks'] ? (int) $preferences['task_lead_minutes'] : null);
            $this->events($user, $local);

            foreach (['morning', 'evening'] as $routine) {
                if ($preferences[$routine] && $this->isTime($local, $preferences["{$routine}_time"])) {
                    $this->routine($user, $local, $routine);
                }
            }

            if ($preferences['weekly'] && $local->isSunday() && $this->isTime($local, $preferences['weekly_time'])) {
                $next = Period::today(Scope::Week, $user->timezone)->next();

                $this->notifier->notifyOnce($user, 'weekly_planning', "plan:{$next->key()}", [
                    'title' => 'Plan the week ahead',
                    'body' => 'Ten minutes now makes Monday easier.',
                    'url' => "/plan/{$next->key()}",
                ]);
            }

            if ($preferences['monthly'] && $local->day === 1 && $this->isTime($local, '08:00')) {
                $this->notifier->notifyOnce($user, 'month_rollover', "month:{$local->format('Y-m')}", [
                    'title' => "It’s {$local->format('F')}",
                    'body' => "Look back at {$local->subMonthNoOverflow()->format('F')} and set this month’s goals.",
                    'url' => "/month/{$local->format('Y-m')}",
                ]);
            }

            if ($preferences['rewards']) {
                $this->rewardDeadlines($user, $now);
            }
        }
    }

    /**
     * Today's tasks: at the moment chosen for each, or shortly before those
     * with a time if nothing was chosen. A null lead means only what was chosen.
     */
    private function tasks(User $user, CarbonImmutable $local, ?int $lead): void
    {
        $today = $local->toDateString();
        $reminders = Reminder::where('user_id', $user->id)->whereNotNull('item_id')
            ->whereIn('item_id', fn ($q) => $q->select('id')->from('items')->whereDate('due_date', $today))
            ->get()->keyBy('item_id');

        $tasks = $this->mine(Item::withoutGlobalScope('household'), $user)
            ->where('scope', Scope::Day)
            ->where('status', ItemStatus::Open)
            ->whereDate('due_date', $today)
            ->get();

        foreach ($tasks as $task) {
            $chosen = $reminders->get($task->id);
            $due = $task->due_time === null ? null : CarbonImmutable::parse("{$today} {$task->due_time}", $user->timezone);

            $this->remind(
                $user, $local, 'task_reminder', "task:{$task->id}", $task->title, $due,
                // A task given a time since goes by its time again.
                $chosen?->mode === 'at' && $due !== null ? null : $chosen,
                $lead, $task->id,
            );
        }
    }

    /** Today's calendar events, for which a reminder was asked. */
    private function events(User $user, CarbonImmutable $local): void
    {
        $reminders = Reminder::where('user_id', $user->id)->whereNotNull('event_id')
            ->where('mode', '!=', 'off')
            ->whereDate('date', '>=', $local->subDay()->toDateString())
            ->get()->keyBy('event_id');

        if ($reminders->isEmpty()) {
            return;
        }

        $events = Event::withoutGlobalScope('household')
            ->where('household_id', $user->household_id)
            ->whereIn('id', $reminders->keys())
            ->where(fn (Builder $q) => $q->whereNull('google_calendar_id')
                ->orWhereNotIn('google_calendar_id', $user->hiddenCalendars()->select('google_calendars.id')))
            ->get();

        foreach ($events as $event) {
            $chosen = $reminders->get($event->id);

            // A time of day is for the day it was set on.
            if ($chosen->mode === 'at' && $chosen->date->toDateString() !== $local->toDateString()) {
                continue;
            }

            $start = $event->all_day ? null : $event->starts_at->toImmutable()->setTimezone($user->timezone);

            $this->remind($user, $local, 'event_reminder', "event:{$event->id}", $event->title, $start, $chosen, null);
        }
    }

    /** Send one reminder if its moment has come. */
    private function remind(
        User $user, CarbonImmutable $local, string $type, string $key, string $title,
        ?CarbonImmutable $start, ?Reminder $chosen, ?int $lead, ?int $itemId = null,
    ): void {
        if ($chosen?->mode === 'off') {
            return;
        }

        $today = $local->toDateString();

        if ($chosen?->mode === 'at') {
            if ($this->isTime($local, $chosen->time)) {
                $this->notifier->notifyOnce($user, $type, "{$key}:{$today}@{$chosen->time}", [
                    'title' => $title,
                    'body' => $start === null ? 'Today' : 'At '.$start->format('g:i A'),
                    'url' => "/day/{$today}",
                ], $itemId);
            }

            return;
        }

        $minutes = $chosen->minutes ?? $lead;

        // From the lead time until it starts; after that it is too late to be a reminder.
        if ($start === null || $minutes === null || $local->lt($start->subMinutes($minutes)) || $local->gt($start)) {
            return;
        }

        $suffix = $chosen === null ? '' : ":{$minutes}";

        $this->notifier->notifyOnce($user, $type, "{$key}:{$start->format('Y-m-d\TH:i')}{$suffix}", [
            'title' => $title,
            'body' => $local->gte($start->subMinute()) ? 'Now' : 'At '.$start->format('g:i A'),
            'url' => "/day/{$start->toDateString()}",
        ], $itemId);
    }

    /**
     * A nudge for the morning or evening routine, if anything in it is still to
     * do. Without routines, it is about every habit there is.
     */
    private function routine(User $user, CarbonImmutable $local, string $routine): void
    {
        $today = $local->toDateString();

        $tasks = $this->mine(Item::withoutGlobalScope('household'), $user)
            ->where('scope', Scope::Day)
            ->where('status', ItemStatus::Open)
            ->where('routine', $routine)
            ->whereDate('due_date', $today)
            // Without routines these are ordinary tasks.
            ->when(! $user->routines_enabled, fn (Builder $q) => $q->whereRaw('1 = 0'))
            ->count();

        $habits = Habit::withoutGlobalScopes()
            ->where('user_id', $user->id)
            ->when($user->routines_enabled, fn (Builder $q) => $q->where('routine', $routine))
            ->where(fn (Builder $q) => $q->whereNull('active_from')->orWhereDate('active_from', '<=', $today))
            ->where(fn (Builder $q) => $q->whereNull('active_to')->orWhereDate('active_to', '>=', $today))
            ->whereDoesntHave('checks', fn (Builder $q) => $q->whereDate('date', $today)->where('done', true))
            ->count();

        $count = $tasks + $habits;

        if ($count === 0) {
            return;
        }

        $this->notifier->notifyOnce($user, "{$routine}_routine", "routine:{$routine}:{$today}", [
            'title' => $user->routines_enabled ? ucfirst($routine).' routine' : 'Habits',
            'body' => match (true) {
                $user->routines_enabled => $count === 1 ? '1 thing to do.' : "{$count} things to do.",
                default => $count === 1 ? '1 habit to do.' : "{$count} habits to do.",
            },
            'url' => "/day/{$today}",
        ]);
    }

    /** One warning when a reward that hasn't been earned yet has a day or less to go. */
    private function rewardDeadlines(User $user, CarbonImmutable $now): void
    {
        $rewards = Reward::withoutGlobalScope('household')
            ->where('household_id', $user->household_id)
            ->where('status', RewardStatus::Active)
            ->where('deadline', '>', $now)
            ->where('deadline', '<=', $now->addDay())
            ->where(fn (Builder $q) => $q->whereNull('beneficiary_user_id')->orWhere('beneficiary_user_id', $user->id))
            ->get();

        foreach ($rewards as $reward) {
            $hours = max(1, (int) round($now->diffInMinutes($reward->deadline) / 60));

            $this->notifier->notifyOnce($user, 'reward_deadline', "reward-deadline:{$reward->id}:{$reward->deadline->timestamp}", [
                'title' => "“{$reward->title}” is nearly out of time",
                'body' => $hours === 1 ? 'About an hour left to earn it.' : "About {$hours} hours left to earn it.",
                'url' => '/rewards',
            ]);
        }
    }

    /** Whether the clock has reached a time of day, and not long ago. */
    private function isTime(CarbonImmutable $local, string $time): bool
    {
        $at = CarbonImmutable::parse("{$local->toDateString()} {$time}", $local->timezone);

        return $local->gte($at) && $local->lt($at->addMinutes(self::GRACE_MINUTES));
    }

    /** The person's own items and the ones that belong to both, in the sections that are on. */
    private function mine(Builder $query, User $user): Builder
    {
        return $query
            ->where('household_id', $user->household_id)
            ->inShownCategories($user->household)
            ->where(fn (Builder $q) => $q->where('assignee_user_id', $user->id)->orWhereNull('assignee_user_id'));
    }
}
