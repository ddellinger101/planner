<?php

use App\Models\Category;
use Illuminate\Support\Facades\DB;

it('sorts the old ten boxes into the new four without losing what they said', function () {
    $user = signIn();
    $add = fn (string $bucket, string $title, array $extra = []) => DB::table('brain_dump_items')->insert([
        'household_id' => $user->household_id, 'created_by' => $user->id, 'bucket' => $bucket, 'title' => $title, ...$extra,
    ]);
    $slug = fn (string $slug) => Category::where('slug', $slug)->value('id');

    $add('must_do', 'Passport');
    $add('should_do', 'Trip');
    $add('only_4_you', 'New set list');
    $add('kids_stuff', 'Camp');
    $add('health_habits', 'Vitamins');
    $add('other', 'Misc');
    $add('call', 'The vet');
    $add('call', 'Call mom');
    $add('email', 'Landlord');
    $add('email', 'From Google', ['google_task_id' => 'g1']);
    $add('buy', 'Bulbs');

    (require database_path('migrations/2026_11_29_000001_rename_health_and_simplify_brain_dump.php'))->sortIntoNewBoxes();

    $items = collect($this->getJson('/api/brain-dump')->assertOk()->json('items'))
        ->mapWithKeys(fn ($item) => [$item['title'] => [$item['bucket'], $item['suggested_category_id']]])
        ->sortKeys()->all();

    expect($items)->toBe([
        'Bulbs' => ['buy', null],
        'Call mom' => ['contact', null],
        'Call: The vet' => ['contact', null],
        'Camp' => ['could_do', $slug('family')],
        'Email: Landlord' => ['contact', null],
        'From Google' => ['contact', null],
        'Misc' => ['could_do', null],
        'New set list' => ['could_do', $slug('only-4-you')],
        'Passport' => ['must_do', null],
        'Trip' => ['could_do', null],
        'Vitamins' => ['could_do', $slug('health')],
    ])->and(Category::where('slug', 'health')->value('name'))->toBe('Personal');
});
