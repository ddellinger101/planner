<?php

use App\Models\BrainDumpItem;
use App\Models\Category;
use App\Models\GoogleAccount;
use App\Models\ImportantDate;
use App\Models\Item;
use App\Models\PushSubscription;
use App\Services\Google\GoogleClient;
use App\Services\Google\GoogleTasksService;
use App\Services\Google\TaskSync;
use App\Services\Push\PushSender;
use App\Services\Push\ReminderPlanner;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Tests\Fakes\FakeGoogleTasks;
use Tests\Fakes\FakePushSender;

beforeEach(function () {
    // Monday, midday in New York.
    $this->travelTo(CarbonImmutable::parse('2027-01-04 12:00', 'America/New_York'));
    $this->user = signIn();
    $this->categories = Category::pluck('id', 'slug');
});

function googleAccount(int $userId): GoogleAccount
{
    return GoogleAccount::create([
        'user_id' => $userId, 'google_sub' => 'sub', 'email' => 'someone@example.com',
        'refresh_token' => 'refresh', 'access_token' => 'access', 'expires_at' => now()->addHour(),
        'scopes' => [GoogleClient::SCOPE_TASKS],
    ]);
}

function turn(string $slug, bool $shown)
{
    return test()->patchJson("/api/categories/{$slug}", ['shown' => $shown]);
}

it('turns a section off and on for the whole household', function () {
    turn('wedding', false)->assertOk()->assertJsonPath('household.hidden_categories', ['wedding']);
    turn('other', false)->assertOk()->assertJsonPath('household.hidden_categories', ['wedding', 'other']);
    turn('other', true)->assertOk()->assertJsonPath('household.hidden_categories', ['wedding']);

    signIn($this->user->household);

    expect($this->getJson('/api/categories')->assertOk()->json('*.slug'))
        ->toContain('other')->not->toContain('wedding')
        ->and($this->getJson('/api/categories?all=1')->json('*.slug'))->toContain('wedding');

    // Someone else's planner is their own.
    signIn();
    expect($this->getJson('/api/categories')->json('*.slug'))->toContain('wedding');
});

it('only turns off the optional sections', function () {
    turn('home', false)->assertStatus(422);
    turn('nonsense', false)->assertNotFound();
    $this->patchJson('/api/categories/wedding', [])->assertJsonValidationErrors('shown');
});

it('leaves a section that is off out of every list and count, and brings it all back', function () {
    foreach (['wedding', 'home'] as $slug) {
        foreach (['2027-01-04', '2027-01-02', '2027-W01', '2026-W53'] as $key) {
            Item::factory()->ownedBy($this->user)->period($key)->create(['category_id' => $this->categories[$slug]]);
        }

        ImportantDate::create(['title' => $slug, 'date' => '2027-01-09', 'category_id' => $this->categories[$slug]]);
    }

    ImportantDate::create(['title' => 'No category', 'date' => '2027-01-10']);

    $counts = fn () => [
        count($this->getJson('/api/items?period_key=2027-01-04')->assertOk()->json()),
        count($this->getJson('/api/items?from=2027-01-01&to=2027-01-31')->json()),
        count($this->getJson('/api/items/overdue?before=2027-01-04')->json()),
        count($this->getJson('/api/items/summary?period_keys[]=2027-W01')->json()),
        count($this->getJson('/api/important-dates?from=2027-01-01&to=2027-01-31')->json()),
        $this->getJson('/api/reviews/pending')->json('0.open_count'),
    ];

    expect($counts())->toBe([2, 4, 2, 2, 3, 2]);

    turn('wedding', false);
    expect($counts())->toBe([1, 2, 1, 1, 2, 1])
        ->and(Item::where('category_id', $this->categories['wedding'])->count())->toBe(4);

    turn('wedding', true);
    expect($counts())->toBe([2, 4, 2, 2, 3, 2]);
});

it('does not fold a new goal into one of the same name in a section that is off', function () {
    $hidden = Item::factory()->ownedBy($this->user)->period('2027-01')
        ->create(['title' => 'Set the budget', 'category_id' => $this->categories['wedding'], 'assignee_user_id' => null]);
    turn('wedding', false);

    $this->postJson('/api/items', [
        'title' => 'Set the budget', 'category_id' => $this->categories['finances'], 'scope' => 'month', 'period_key' => '2027-01',
    ])->assertCreated();

    expect($hidden->fresh()->category_id)->toBe($this->categories['wedding']);
});

it('sends no reminder for a task in a section that is off', function () {
    $push = new FakePushSender;
    $this->app->instance(PushSender::class, $push);
    PushSubscription::create(['user_id' => $this->user->id, 'endpoint' => 'https://push.example.com/1', 'p256dh' => 'key', 'auth' => 'secret']);
    Item::factory()->ownedBy($this->user)->period('2027-01-04')->create([
        'category_id' => $this->categories['wedding'], 'due_time' => '12:05',
    ]);

    turn('wedding', false);
    app(ReminderPlanner::class)->run();
    $this->assertDatabaseCount('scheduled_notifications', 0);

    turn('wedding', true);
    app(ReminderPlanner::class)->run();
    $this->assertDatabaseCount('scheduled_notifications', 1);
});

it('makes no Google list for a section that is off, and keeps its undated tasks off the Brain Dump', function () {
    $google = new FakeGoogleTasks;
    $this->app->instance(GoogleTasksService::class, $google);
    $account = googleAccount($this->user->id);

    turn('wedding', false);
    app(TaskSync::class)->createMissingLists($account);

    expect(collect($google->lists)->pluck('title')->all())->toContain('Other')->not->toContain('Wedding');

    $list = $account->taskLists()->create(['google_list_id' => 'w', 'title' => 'Wedding', 'category_id' => $this->categories['wedding']]);
    BrainDumpItem::create(['created_by' => $this->user->id, 'bucket' => 'could_do', 'title' => 'Hidden', 'google_task_list_id' => $list->id]);
    BrainDumpItem::create(['created_by' => $this->user->id, 'bucket' => 'could_do', 'title' => 'Shown']);

    expect($this->getJson('/api/brain-dump')->json('items.*.title'))->toBe(['Shown']);
});

it('starts with Wedding off, Other back and its old Google list linked again', function () {
    $migration = require database_path('migrations/2026_12_28_000001_make_wedding_and_other_optional.php');
    $chore = Item::factory()->ownedBy($this->user)->period('2027-01-04')->create(['category_id' => $this->categories['other']]);

    $migration->down();
    expect($chore->fresh()->category_id)->toBe($this->categories['home'])
        ->and(Category::where('slug', 'other')->exists())->toBeFalse();

    $list = googleAccount($this->user->id)->taskLists()->create(['google_list_id' => 'o', 'title' => 'Other', 'category_id' => null]);
    $migration->up();

    $other = Category::where('slug', 'other')->sole();
    expect(json_decode(DB::table('households')->value('hidden_categories')))->toBe(['wedding'])
        ->and($list->fresh()->category_id)->toBe($other->id)
        ->and($other->sort)->toBe(Category::max('sort'));
});
