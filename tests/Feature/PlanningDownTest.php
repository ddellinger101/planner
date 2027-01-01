<?php

use App\Models\BrainDumpItem;
use App\Models\Category;
use App\Models\Item;
use App\Models\User;

/** Capture something and add it to the plan; returns the planner item. */
function planFromDump(string $title, string $periodKey, array $options = []): Item
{
    $id = test()->postJson('/api/brain-dump', ['bucket' => 'must_do', 'title' => $title])->assertCreated()->json('id');

    return Item::find(test()->postJson("/api/brain-dump/{$id}/assign", ['period_key' => $periodKey, ...$options])
        ->assertCreated()->json('id'));
}

beforeEach(function () {
    $this->travelTo('2027-01-01 17:00:00');
    $this->user = signIn();
    $this->category = fn (string $slug) => Category::where('slug', $slug)->value('id');
});

it('moves a goal to another quarter, but not in next to itself', function () {
    $goal = planFromDump('Paint the porch', '2027-Q1');
    $twin = planFromDump('paint the porch!', '2027-Q3');

    $this->patchJson("/api/items/{$goal->id}", ['period_key' => '2027-Q2'])
        ->assertOk()->assertJson(['scope' => 'quarter', 'period_key' => '2027-Q2', 'due_date' => null]);
    $this->patchJson("/api/items/{$goal->id}", ['period_key' => '2027-Q3'])->assertConflict();

    expect($goal->refresh()->period_key)->toBe('2027-Q2')->and($twin->refresh()->period_key)->toBe('2027-Q3');
});

it('lists what the Brain Dump put into a period, at any depth, and only what is still open', function () {
    planFromDump('Later', '2027-Q3');
    planFromDump('On a day', '2027-02-10');
    planFromDump('Whole year', '2027');
    planFromDump('This week', '2026-W53'); // runs into January
    planFromDump('Last month', '2026-12');
    planFromDump('Next year', '2028-Q1');
    planFromDump('Repeats', '2027-01-04', ['recurrence_rule' => 'FREQ=WEEKLY']);
    planFromDump('Finished', '2027-Q1')->update(['status' => 'done']);
    $theirs = User::factory()->create(['household_id' => $this->user->household_id]);
    planFromDump('Theirs', '2027-Q1', ['category_id' => ($this->category)('health')])->update(['assignee_user_id' => $theirs->id]);
    $this->postJson('/api/items', [
        'title' => 'Typed on the page', 'category_id' => ($this->category)('home'), 'scope' => 'year', 'period_key' => '2027',
    ])->assertCreated();

    $titles = fn (string $key) => $this->getJson("/api/brain-dump/planned?period_key={$key}")->assertOk()->collect()->pluck('title')->all();

    expect($titles('2027'))->toBe(['This week', 'Whole year', 'Repeats', 'On a day', 'Later'])
        ->and($titles('2027-Q3'))->toBe(['Whole year', 'Later']);
});

it('puts the chosen ones back in their boxes, with the copies placed from them', function () {
    $back = planFromDump('Fix the fence', '2027', ['category_id' => ($this->category)('family')]);
    $back->update(['title' => 'Fix the back fence']);
    $copy = fn (string $key) => Item::find($this->postJson('/api/items', [
        'title' => 'Fix the back fence', 'category_id' => $back->category_id, 'scope' => 'quarter',
        'period_key' => $key, 'parent_item_id' => $back->id,
    ])->json('id'));
    [$open, $done] = [$copy('2027-Q1'), $copy('2027-Q2')];
    $done->update(['status' => 'done']);
    $kept = planFromDump('Stays put', '2027-Q1');
    $typed = Item::create(['household_id' => $this->user->household_id, 'created_by' => $this->user->id, 'title' => 'Typed',
        'category_id' => $back->category_id, 'scope' => 'year', 'period_key' => '2027']);

    // An id that didn't come from the Brain Dump is ignored.
    $this->postJson('/api/brain-dump/take-back', ['period_key' => '2027', 'item_ids' => [$back->id, $typed->id]])
        ->assertOk()->assertExactJson(['returned' => 1]);

    $this->getJson('/api/brain-dump')->assertJsonCount(1, 'items')->assertJsonFragment([
        'title' => 'Fix the back fence', 'bucket' => 'must_do', 'suggested_category_id' => $back->category_id,
    ]);
    $this->assertSoftDeleted($back);
    $this->assertSoftDeleted($open);

    expect([$done->refresh(), $kept->refresh(), $typed->refresh()])->each(fn ($item) => $item->trashed()->toBeFalse())
        // And it can be planned again.
        ->and($this->postJson('/api/brain-dump/'.BrainDumpItem::whereNull('assigned_item_id')->sole()->id.'/assign', ['period_key' => '2027-Q4'])->status())->toBe(201);
});

it('takes back nothing of another household’s', function () {
    $item = planFromDump('Private', '2027-Q1');
    signIn();

    $this->getJson('/api/brain-dump/planned?period_key=2027')->assertOk()->assertExactJson([]);
    $this->postJson('/api/brain-dump/take-back', ['period_key' => '2027', 'item_ids' => [$item->id]])
        ->assertExactJson(['returned' => 0]);

    expect(Item::withoutGlobalScopes()->find($item->id)->deleted_at)->toBeNull();
});

describe('goals that repeat', function () {
    $keys = fn () => Item::whereNotNull('parent_item_id')->orderBy('period_key')->pluck('period_key')->all();

    it('puts a goal in every month or quarter of the year, and counts how it is going', function () use ($keys) {
        $goal = planFromDump('Book club', '2027', ['repeats_every' => 'month']);

        expect($keys())->toHaveCount(12)->toContain('2027-01', '2027-12')
            ->and(Item::where('period_key', '2027-05')->sole())
            ->title->toBe('Book club')->category_id->toBe($goal->category_id)->parent_item_id->toBe($goal->id);

        Item::where('period_key', '2027-01')->sole()->update(['status' => 'done']);

        $this->getJson('/api/items?period_key=2027')->assertOk()
            ->assertJson([['repeats_every' => 'month', 'copies_total' => 12, 'copies_done' => 1]]);

        // Switched to every quarter: January happened and stays.
        $this->patchJson("/api/items/{$goal->id}", ['repeats_every' => 'quarter'])->assertOk();
        expect($keys())->toBe(['2027-01', '2027-Q1', '2027-Q2', '2027-Q3', '2027-Q4']);

        $this->patchJson("/api/items/{$goal->id}", ['repeats_every' => null])->assertOk();
        expect($keys())->toBe(['2027-01']);
    });

    it('starts from the period under way, and uses the goal a period already has', function () use ($keys) {
        $this->travelTo('2027-08-15 17:00:00');
        $mine = planFromDump('Deep clean', '2027-Q4');
        $goal = $this->postJson('/api/items', [
            'title' => 'Deep clean', 'category_id' => $mine->category_id, 'scope' => 'year', 'period_key' => '2027', 'repeats_every' => 'quarter',
        ])->assertCreated()->json('id');

        expect($keys())->toBe(['2027-Q3', '2027-Q4'])->and($mine->refresh()->parent_item_id)->toBe($goal);
    });

    it('passes on a new name, and goes away with the goal', function () {
        $goal = planFromDump('Book', '2027-Q1', ['repeats_every' => 'month']);
        $this->patchJson("/api/items/{$goal->id}", ['title' => 'Book club'])->assertOk();
        expect(Item::where('parent_item_id', $goal->id)->pluck('title')->unique()->all())->toBe(['Book club']);

        $this->deleteJson("/api/items/{$goal->id}")->assertNoContent();
        expect(Item::count())->toBe(0);
    });

    it('moves its months along when its quarter changes', function () use ($keys) {
        $goal = planFromDump('Book', '2027-Q1', ['repeats_every' => 'month']);
        $this->patchJson("/api/items/{$goal->id}", ['period_key' => '2027-Q2'])->assertOk();

        expect($keys())->toBe(['2027-04', '2027-05', '2027-06']);
    });

    it('repeats again in the next year when it is carried forward', function () use ($keys) {
        $goal = planFromDump('Deep clean', '2027', ['repeats_every' => 'quarter']);
        $this->travelTo('2028-01-02 17:00:00');
        $this->postJson("/api/items/{$goal->id}/carry")->assertCreated()->assertJson(['repeats_every' => 'quarter']);

        expect($keys())->toContain('2028-Q1', '2028-Q4');
    });

    it('goes back to the Brain Dump as one item', function () {
        $goal = planFromDump('Book club', '2027', ['repeats_every' => 'month']);
        $task = planFromDump('Water plants', '2027-01-04', ['recurrence_rule' => 'FREQ=WEEKLY']);
        expect(Item::count())->toBeGreaterThan(14);

        $this->postJson('/api/brain-dump/take-back', ['period_key' => '2027', 'item_ids' => [$goal->id, $task->id]])->assertOk();

        expect(Item::count())->toBe(0);
        $this->getJson('/api/brain-dump')->assertJsonCount(2, 'items');
    });

    it('refuses a repeat that doesn\'t fit the goal', function (string $period, string $every) {
        $this->postJson('/api/items', [
            'title' => 'No', 'category_id' => ($this->category)('home'), 'scope' => strlen($period) === 4 ? 'year' : 'week', 'period_key' => $period, 'repeats_every' => $every,
        ])->assertJsonValidationErrorFor('repeats_every');
    })->with([['2027', 'week'], ['2027-W02', 'month']]);
});
