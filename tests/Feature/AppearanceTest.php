<?php

use App\Models\Category;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    Storage::fake('local');
    $this->user = signIn();
});

// A 1×1 PNG, so the test doesn't need an image library.
$photo = fn () => UploadedFile::fake()->createWithContent('hike.png', base64_decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
));

it('keeps colors apart from the theme, and each person\'s their own', function () {
    $partner = User::factory()->create(['household_id' => $this->user->household_id]);

    $this->getJson('/api/me')->assertJsonPath('user.palette', 'theme')->assertJsonPath('user.background', 'hills');

    $this->patchJson('/api/me', ['theme' => 'mine', 'palette' => 'christmas', 'background' => 'forest'])->assertOk()
        ->assertJsonPath('user.theme', 'mine')
        ->assertJsonPath('user.palette', 'christmas')
        ->assertJsonPath('user.background', 'forest');
    $this->patchJson('/api/me', ['palette' => 'rwb'])->assertJsonPath('user.theme', 'mine');

    expect($partner->refresh()->palette)->toBe('theme');

    $this->patchJson('/api/me', ['palette' => 'plaid', 'background' => 'moon'])
        ->assertJsonValidationErrors(['palette', 'background']);
});

it('keeps one private photo per person', function () use ($photo) {
    $this->patchJson('/api/me', ['background' => 'photo'])->assertJsonValidationErrors('background');

    $first = $this->postJson('/api/me/background', ['photo' => $photo()])->assertOk()
        ->assertJsonPath('user.background', 'photo')->json('user.background_photo');
    Storage::disk('local')->assertExists("backgrounds/{$first}");

    $second = $this->postJson('/api/me/background', ['photo' => $photo()])->json('user.background_photo');
    Storage::disk('local')->assertMissing("backgrounds/{$first}");
    $this->get('/api/me/background')->assertOk()
        ->assertHeader('Content-Type', 'image/png')->assertHeader('X-Content-Type-Options', 'nosniff');

    $this->actingAs(User::factory()->create(['household_id' => $this->user->household_id]));
    $this->get('/api/me/background')->assertNotFound();

    $this->actingAs($this->user->refresh());
    $this->deleteJson('/api/me/background')->assertJsonPath('user.background', 'hills')->assertJsonPath('user.background_photo', null);
    Storage::disk('local')->assertMissing("backgrounds/{$second}");
});

it('takes only photos', function () {
    $svg = UploadedFile::fake()->createWithContent('x.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
    $page = UploadedFile::fake()->createWithContent('x.jpg', '<html><script>1</script></html>');

    foreach ([$svg, $page] as $file) {
        $this->postJson('/api/me/background', ['photo' => $file])->assertJsonValidationErrors('photo');
    }
});

it('reports each habit\'s icon and color', function () {
    $this->postJson('/api/habits', ['title' => 'Read', 'icon' => 'book', 'color' => '#d64545'])->assertCreated();

    $this->getJson('/api/reports/routines?from=2026-01-01&to=2030-01-01')->assertOk()
        ->assertJsonPath('habits.0.icon', 'book')
        ->assertJsonPath('habits.0.color', '#d64545');
});

it('has a palette recolor every color a habit or category can have', function () {
    $styles = file_get_contents(resource_path('scss/_palettes.scss'));
    preg_match_all("/value: '(#[0-9a-f]{6})'/", file_get_contents(resource_path('js/api/habits.ts')), $habits);

    expect($habits[1])->toHaveCount(12);

    foreach ([...$habits[1], ...Category::pluck('color')] as $color) {
        expect($styles)->toContain("'{$color}'");
    }

    foreach (User::PALETTES as $palette) {
        expect(file_get_contents(resource_path('js/lib/theme.ts')))->toContain("id: '{$palette}'")
            ->and($styles)->toContain($palette === 'theme' ? "data-palette='theme'" : "'{$palette}'");
    }
});
