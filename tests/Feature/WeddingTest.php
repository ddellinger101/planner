<?php

use App\Models\Category;
use App\Models\ImportantDate;
use App\Models\Item;
use Illuminate\Support\Facades\DB;

function slugId(string $slug): int
{
    return Category::where('slug', $slug)->value('id');
}

function importWeddingChecklist(): void
{
    (require database_path('migrations/2026_12_13_000002_import_wedding_checklist.php'))->up();
}

beforeEach(function () {
    $this->user = signIn();
});

describe('the Wedding category', function () {
    it('takes the place of Other, which moves what it held to Home', function () {
        $wedding = slugId('wedding');
        // As it was before Other came back as a category of its own.
        DB::table('categories')->where('slug', 'other')->delete();
        DB::table('categories')->where('id', $wedding)->update(['slug' => 'other', 'name' => 'Other']);
        $chore = Item::factory()->ownedBy($this->user)->period('2027-01-04')->create(['category_id' => $wedding]);

        (require database_path('migrations/2026_12_13_000001_turn_other_into_wedding.php'))->up();

        expect(Category::find($wedding)->only(['slug', 'name', 'icon']))
            ->toBe(['slug' => 'wedding', 'name' => 'Wedding', 'icon' => 'gem'])
            ->and($chore->fresh()->category_id)->toBe(slugId('home'));
    });

    it('gives new wedding tasks and goals to both people', function () {
        foreach (['2027-01-04', '2027-01'] as $key) {
            $this->postJson('/api/items', [
                'title' => "Call the venue {$key}", 'category_id' => slugId('wedding'),
                'scope' => strlen($key) === 7 ? 'month' : 'day', 'period_key' => $key,
            ])->assertCreated()->assertJsonPath('assignee_user_id', null);
        }

        // Other day tasks are still their maker's.
        $this->postJson('/api/items', [
            'title' => 'Mow', 'category_id' => slugId('home'), 'scope' => 'day', 'period_key' => '2027-01-04',
        ])->assertJsonPath('assignee_user_id', $this->user->id);
    });

    it('leaves goals with a due date out of a date range, which lists day tasks', function () {
        Item::factory()->ownedBy($this->user)->period('2027-01')->create(['due_date' => '2027-01-15']);
        $task = Item::factory()->ownedBy($this->user)->period('2027-01-15')->create();

        $this->getJson('/api/items?from=2027-01-01&to=2027-01-31')
            ->assertOk()->assertJsonCount(1)->assertJsonPath('0.id', $task->id);
    });
});

describe('the checklist import', function () {
    it('adds the checklist under quarter and year goals, for both people, once', function () {
        importWeddingChecklist();
        importWeddingChecklist();

        $items = Item::where('category_id', slugId('wedding'))->get();
        $months = $items->where('scope.value', 'month');

        expect($months)->toHaveCount(39)
            ->and($items->where('scope.value', 'quarter'))->toHaveCount(4)
            ->and($items->where('scope.value', 'year'))->toHaveCount(2)
            ->and($items->whereNotNull('assignee_user_id'))->toHaveCount(0)
            ->and($months->whereNull('due_date'))->toHaveCount(0)
            ->and(ImportantDate::sole()->date->toDateString())->toBe('2027-08-21');

        // Each month goal sits under the quarter goal of its month.
        $married = $months->firstWhere('title', 'Get married!');
        expect($married->due_date->toDateString())->toBe('2027-08-21')
            ->and(Item::find($married->parent_item_id)->period_key)->toBe('2027-Q3')
            ->and(Item::find(Item::find($married->parent_item_id)->parent_item_id)->period_key)->toBe('2027');
    });
});

describe('the Wedding report', function () {
    it('returns the wedding day and every wedding item, dropped ones left out', function () {
        importWeddingChecklist();
        Item::where('title', 'Book the officiant')->update(['status' => 'dropped']);
        Item::factory()->ownedBy($this->user)->period('2027-01')->create(['category_id' => slugId('home')]);

        $this->getJson('/api/reports/wedding')
            ->assertOk()
            ->assertJsonPath('date', '2027-08-21')
            ->assertJsonPath('title', 'Our wedding day')
            ->assertJsonCount(39 - 1 + 6, 'items');
    });

    it('is shared with the other person in the household', function () {
        importWeddingChecklist();
        signIn($this->user->household);

        $this->getJson('/api/reports/wedding')->assertOk()->assertJsonCount(45, 'items');
    });
});
