<?php

use App\Models\Category;
use App\Models\Habit;
use App\Models\Item;
use App\Models\User;

beforeEach(function () {
    $this->travelTo('2027-01-20 17:00:00');
    $this->user = signIn();
});

function habit(array $extra = []): Habit
{
    return Habit::create(['user_id' => test()->user->id, 'title' => 'Floss', 'active_from' => '2026-01-01', ...$extra]);
}

it('reports streaks and completion for each habit', function () {
    $floss = habit();
    $run = habit(['title' => 'Run', 'target_per_week' => 3]);

    foreach (['2027-01-18', '2027-01-19', '2027-01-20'] as $date) {
        $floss->checks()->create(['date' => $date]);
    }
    foreach (['2027-01-11', '2027-01-13', '2027-01-15'] as $date) {
        $run->checks()->create(['date' => $date]);
    }

    $this->getJson('/api/habits/stats')
        ->assertOk()
        ->assertJsonPath("{$floss->id}.streak_unit", 'days')
        ->assertJsonPath("{$floss->id}.current_streak", 3)
        ->assertJsonPath("{$floss->id}.completion", 10)
        ->assertJsonPath("{$run->id}.streak_unit", 'weeks')
        ->assertJsonPath("{$run->id}.current_streak", 1)
        ->assertJsonPath("{$run->id}.done_total", 3);
});

it('decides what today is in the user\'s timezone', function () {
    $floss = habit();
    $floss->checks()->create(['date' => '2027-01-20']);

    // 2 AM UTC on the 21st is still the evening of the 20th in New York.
    $this->travelTo('2027-01-21 02:00:00');

    $this->getJson('/api/habits/stats')->assertJsonPath("{$floss->id}.current_streak", 1);
});

it('returns an object for no habits at all', function () {
    expect($this->getJson('/api/habits/stats')->assertOk()->getContent())->toBe('{}');
});

it('keeps each person\'s habits from everyone else', function () {
    $partner = User::factory()->create(['household_id' => $this->user->household_id]);
    $mine = habit();
    $theirs = Habit::withoutGlobalScopes()->create([
        'household_id' => $partner->household_id, 'user_id' => $partner->id, 'title' => 'Read', 'active_from' => '2026-01-01', 'sort' => 5,
    ]);
    $range = 'from=2027-01-01&to=2027-01-31';

    // Asking for the other person by name makes no difference.
    foreach (['', "&person={$partner->id}"] as $extra) {
        $this->getJson("/api/habits?{$range}{$extra}")->assertJsonPath('*.title', ['Floss']);
        expect(array_keys($this->getJson("/api/habits/stats?{$range}{$extra}")->json()))->toBe([$mine->id]);
    }

    $this->patchJson("/api/habits/{$theirs->id}", ['title' => 'Mine now'])->assertNotFound();
    $this->putJson("/api/habits/{$theirs->id}/checks/2027-01-20", ['done' => true])->assertNotFound();
    $this->deleteJson("/api/habits/{$theirs->id}")->assertNotFound();
    $this->postJson('/api/habits/reorder', ['ids' => [$theirs->id]])->assertNoContent();
    expect(Habit::withoutGlobalScopes()->find($theirs->id)->only(['title', 'sort']))->toBe(['title' => 'Read', 'sort' => 5]);

    // A habit is made for yourself, and given to no one.
    $id = $this->postJson('/api/habits', ['title' => 'Walk', 'user_id' => $partner->id])->assertCreated()
        ->assertJsonPath('user_id', $this->user->id)->json('id');
    $this->patchJson("/api/habits/{$id}", ['user_id' => $partner->id])->assertJsonPath('user_id', $this->user->id);
});

it('keeps habits out of every category', function () {
    $category = Category::where('slug', 'health')->value('id');
    $id = $this->postJson('/api/habits', ['title' => 'Walk', 'category_id' => $category])->assertCreated()
        ->assertJsonMissingPath('category_id')->json('id');

    expect(Habit::find($id)->category_id)->toBeNull();
});

it('keeps routine tasks from the other person, in every view', function () {
    $partner = User::factory()->create(['household_id' => $this->user->household_id]);
    $make = fn (string $title, ?int $whose, ?string $routine) => Item::create([
        'household_id' => $this->user->household_id, 'created_by' => $partner->id, 'assignee_user_id' => $whose, 'title' => $title,
        'category_id' => Category::where('slug', 'home')->value('id'), 'scope' => 'day', 'period_key' => '2027-01-19',
        'due_date' => '2027-01-19', 'routine' => $routine,
    ]);
    $theirs = $make('Their routine', $partner->id, 'morning');
    $make('Our routine', null, 'morning');
    $make('My routine', $this->user->id, 'evening');
    $make('Their errand', $partner->id, null);
    $seen = ['My routine', 'Our routine', 'Their errand'];
    $titles = fn (string $url) => collect($this->getJson($url)->assertOk()->json())->pluck('title')->sort()->values()->all();

    expect($titles('/api/items?period_key=2027-01-19'))->toBe($seen)
        ->and($titles('/api/items?from=2027-01-18&to=2027-01-20'))->toBe($seen)
        ->and($titles('/api/items/overdue?before=2027-01-20'))->toBe($seen)
        ->and($titles("/api/items?period_key=2027-01-19&person={$partner->id}"))->toBe(['Our routine', 'Their errand'])
        ->and($this->getJson('/api/items/summary?period_keys[]=2027-01-19')->json('0.total'))->toBe(3);

    $this->getJson("/api/items/{$theirs->id}")->assertNotFound();
    $this->patchJson("/api/items/{$theirs->id}", ['status' => 'done'])->assertNotFound();
    $this->deleteJson("/api/items/{$theirs->id}")->assertNotFound();
});

it('puts a new habit at the end and reorders on request', function () {
    $a = $this->postJson('/api/habits', ['title' => 'A'])->json('id');
    $b = $this->postJson('/api/habits', ['title' => 'B'])->json('id');
    $c = $this->postJson('/api/habits', ['title' => 'C'])->json('id');

    $this->getJson('/api/habits')->assertJsonPath('*.id', [$a, $b, $c]);

    $this->postJson('/api/habits/reorder', ['ids' => [$c, $a, $b]])->assertNoContent();

    $this->getJson('/api/habits')->assertJsonPath('*.id', [$c, $a, $b]);
});

it('ignores another household\'s habit when reordering', function () {
    $mine = habit();
    $stranger = User::factory()->create();
    $theirs = Habit::create([
        'household_id' => $stranger->household_id, 'user_id' => $stranger->id, 'title' => 'Theirs',
        'active_from' => '2026-01-01', 'sort' => 5,
    ]);

    $this->postJson('/api/habits/reorder', ['ids' => [$theirs->id, $mine->id]])->assertNoContent();

    expect(Habit::withoutGlobalScopes()->find($theirs->id)->sort)->toBe(5)
        ->and($mine->refresh()->sort)->toBe(1);
});

it('lists the repeating tasks in a routine, one row per series', function () {
    $category = Category::where('slug', 'home')->value('id');
    $make = fn (array $extra) => $this->postJson('/api/items', [
        'title' => 'Make the bed', 'category_id' => $category, 'scope' => 'day', 'period_key' => '2027-01-20', ...$extra,
    ])->json('id');

    $morning = $make(['routine' => 'morning', 'recurrence_rule' => 'FREQ=DAILY']);
    $make(['title' => 'Tidy up', 'routine' => 'evening', 'recurrence_rule' => 'FREQ=DAILY']);
    $make(['title' => 'One-off', 'routine' => 'morning']);

    expect(Item::count())->toBeGreaterThan(100);

    $this->getJson('/api/items?series=1&routine=morning')->assertJsonPath('*.id', [$morning]);
    $this->getJson('/api/items?series=1')->assertJsonCount(2);
    $this->getJson('/api/items?routine=bedtime')->assertJsonValidationErrors('routine');
});

it('gives a habit a color of its own, and takes it away again', function () {
    $floss = habit();

    $this->patchJson("/api/habits/{$floss->id}", ['color' => '#8257d6'])
        ->assertOk()
        ->assertJsonPath('color', '#8257d6');

    $this->patchJson("/api/habits/{$floss->id}", ['color' => 'purple'])->assertUnprocessable();

    // Back to the one that goes with its icon.
    $this->patchJson("/api/habits/{$floss->id}", ['color' => null])
        ->assertOk()
        ->assertJsonPath('color', null);
});

it('starts with routines off, and one list that keeps the order it was shown in', function () {
    $this->getJson('/api/me')->assertJsonPath('user.routines_enabled', false);
    $this->patchJson('/api/me', ['routines_enabled' => true])->assertJsonPath('user.routines_enabled', true);

    foreach (['anytime', 'evening', 'morning', 'morning'] as $sort => $routine) {
        habit(['title' => "{$routine} {$sort}", 'routine' => $routine, 'sort' => $sort]);
    }

    (require database_path('migrations/2026_12_02_000001_add_routines_enabled_to_users.php'))->renumber();

    $this->getJson('/api/habits')->assertJsonPath('*.title', ['morning 2', 'morning 3', 'evening 1', 'anytime 0']);
});
