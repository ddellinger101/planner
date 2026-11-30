<?php

use App\Models\Exercise;
use App\Models\Item;
use App\Models\User;
use App\Models\Workout;
use App\Services\ExerciseCatalog;
use Illuminate\Support\Facades\Http;

beforeEach(function () {
    $this->travelTo('2027-01-20 17:00:00');
    $this->user = signIn();
    $this->bench = Exercise::where('source_id', 'Barbell_Bench_Press_-_Medium_Grip')->firstOrFail();
    $this->plank = Exercise::where('source_id', 'Plank')->firstOrFail();
});

function routine(array $slot): array
{
    return test()->postJson('/api/workout-routines', [
        'name' => 'Push', 'type' => 'push', 'weekdays' => [4, 1],
        'slots' => [['sets' => 2, 'reps' => 8, 'measure' => 'reps', 'increment' => 5, ...$slot]],
    ])->assertCreated()->json();
}

function start(array $routine, int $increase = 0, string $date = '2027-01-22'): array
{
    $slot = $routine['slots'][0];

    return test()->postJson('/api/workouts', [
        'routine_id' => $routine['id'], 'date' => $date,
        'slots' => [['id' => $slot['id'], 'exercise_id' => $slot['exercise_id'], 'increase' => $increase]],
    ])->assertCreated()->json();
}

function lift(array $routine, array $sets, string $date = '2027-01-20'): array
{
    $slot = $routine['slots'][0];

    return test()->putJson('/api/workouts/'.start($routine, 0, $date)['id'], [
        'finish' => true,
        'exercises' => [['exercise_id' => $slot['exercise_id'], 'measure' => $slot['measure'], 'sets' => $sets]],
    ])->assertOk()->json();
}

$done = fn ($weight, $reps) => ['weight' => $weight, 'reps' => $reps, 'done' => true];

it('searches the bundled catalog in any word order', function () {
    expect(Exercise::count())->toBeGreaterThan(800);

    $found = $this->getJson('/api/exercises?q=press+bench+barbell&type=push')->assertOk()->json('exercises');

    expect(array_column($found, 'name'))->toContain($this->bench->name)
        ->and($found[0]['images'][0])->toStartWith('https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/');
});

it('refreshes the catalog in place, and refuses a truncated one', function () {
    $rows = json_decode(file_get_contents(database_path('data/exercises.json')), true);
    $rows[0]['name'] = 'Renamed';
    $rows[0]['images'] = ['../../evil.js', $rows[0]['images'][0]];
    $count = Exercise::count();

    Http::fake(['*' => Http::sequence()->push($rows)->push([])]);
    app(ExerciseCatalog::class)->refresh();

    $renamed = Exercise::where('source_id', $rows[0]['id'])->first();
    expect(Exercise::count())->toBe($count)
        ->and($renamed->name)->toBe('Renamed')
        ->and($renamed->images)->toHaveCount(1)
        ->and(fn () => app(ExerciseCatalog::class)->refresh())->toThrow(RuntimeException::class);
});

it('opens a workout with last time\'s sets, heavier when asked', function () use ($done) {
    $routine = routine(['exercise_id' => $this->bench->id]);
    expect($routine['weekdays'])->toBe([1, 4])->and($routine['slots'][0]['last'])->toBeNull();

    lift($routine, [$done(135, 8), $done(140, 6), ['weight' => 145, 'reps' => 6, 'done' => false]]);
    $this->getJson('/api/workout-routines')->assertJsonCount(2, '0.slots.0.last.sets');

    $same = start($routine);
    expect(array_column($same['exercises'][0]['sets'], 'weight'))->toEqual([135, 140]);
    $this->deleteJson("/api/workouts/{$same['id']}")->assertNoContent();

    $heavier = start($routine, 5);
    expect(array_column($heavier['exercises'][0]['sets'], 'weight'))->toEqual([140, 145])
        ->and(array_column($heavier['exercises'][0]['sets'], 'reps'))->toBe([8, 6])
        ->and($heavier['exercises'][0]['last']['date'])->toBe('2027-01-20');
});

it('adds time to a hold that has no weight', function () use ($done) {
    $routine = routine(['exercise_id' => $this->plank->id, 'measure' => 'seconds', 'reps' => 30]);
    lift($routine, [$done(null, 50)]);

    expect(array_column(start($routine, 5)['exercises'][0]['sets'], 'reps'))->toBe([55, 55]);
});

it('allows one workout at a time and needs a set done to finish', function () {
    $routine = routine(['exercise_id' => $this->bench->id]);
    $id = start($routine)['id'];
    $this->postJson('/api/workouts', ['routine_id' => $routine['id'], 'date' => '2027-01-20'])->assertConflict();

    $this->getJson('/api/workouts')->assertJsonPath('active.id', $id);
    $this->putJson("/api/workouts/{$id}", ['finish' => true, 'exercises' => [
        ['exercise_id' => $this->bench->id, 'measure' => 'reps', 'sets' => [['weight' => 1, 'reps' => 1, 'done' => false]]],
    ]])->assertUnprocessable();
    // The refusal left the sets as they were.
    $this->getJson("/api/workouts/{$id}")->assertJsonCount(2, 'exercises.0.sets');
});

it('swaps within a muscle, leaving what was just done for last', function () use ($done) {
    lift(routine(['exercise_id' => $this->bench->id]), [$done(135, 8)]);
    // The same kind of movement as the bench press, so only freshness tells them apart.
    $other = Exercise::where('muscle', 'chest')->where('mechanic', 'compound')->where('force', 'push')
        ->where('id', '!=', $this->bench->id)->first();

    $found = $this->getJson("/api/exercises/{$other->id}/alternatives")->assertOk()->json();
    $exercises = array_column($found, 'exercise');

    expect($found)->toHaveCount(8)
        ->and(array_unique(array_column($exercises, 'muscle')))->toBe(['chest'])
        ->and(array_unique(array_column($exercises, 'mechanic')))->toBe(['compound'])
        ->and(array_column($exercises, 'id'))->not->toContain($other->id)->not->toContain($this->bench->id);
});

it('suggests a routine for each type of day', function (string $type, int $count) {
    $found = $this->getJson("/api/exercises/suggest?type={$type}")->assertOk()->json();

    expect($found)->toHaveCount($count)->and(array_unique(array_column($found, 'id')))->toHaveCount($count);
})->with([['push', 6], ['pull', 6], ['legs', 6], ['core', 5]]);

it('keeps workouts, routines and custom exercises to their owners', function () use ($done) {
    $routine = routine(['exercise_id' => $this->bench->id]);
    $workout = lift($routine, [$done(135, 8)]);
    $custom = $this->postJson('/api/exercises', ['name' => 'Odd Machine', 'muscle' => 'chest'])->assertCreated()->json('id');

    // Someone in the same house: workouts of their own, custom exercises shared.
    signIn($this->user->household);
    $this->getJson('/api/workout-routines')->assertExactJson([]);
    $this->getJson("/api/workouts/{$workout['id']}")->assertNotFound();
    $this->deleteJson("/api/workout-routines/{$routine['id']}")->assertNotFound();
    $this->postJson('/api/workouts', ['routine_id' => $routine['id'], 'date' => '2027-01-20'])->assertUnprocessable();
    $this->getJson('/api/reports/workouts?to=2027-12-31')->assertExactJson([]);
    $this->getJson('/api/exercises?q=odd+machine')->assertJsonPath('total', 1);

    // A stranger: none of it.
    $this->actingAs(User::factory()->create());
    $this->getJson('/api/exercises?q=odd+machine')->assertJsonPath('total', 0);
    $this->postJson('/api/workout-routines', ['name' => 'X', 'type' => 'push', 'weekdays' => [], 'slots' => [
        ['exercise_id' => $custom, 'sets' => 1, 'reps' => 1, 'measure' => 'reps', 'increment' => 5],
    ]])->assertUnprocessable();
});

it('keeps a workout and reports it when its routine is deleted', function () use ($done) {
    $routine = routine(['exercise_id' => $this->bench->id]);
    $workout = lift($routine, [$done(135, 8)]);
    $this->deleteJson("/api/workout-routines/{$routine['id']}")->assertNoContent();

    expect(Workout::find($workout['id'])->workout_routine_id)->toBeNull();
    $this->getJson('/api/workouts')->assertJsonPath('recent.0.sets_count', 1)->assertJsonPath('recent.0.exercise_count', 1);
    $this->getJson('/api/reports/workouts?from=2027-01-01&to=2027-01-31')
        ->assertJsonPath('0.type', 'push')
        ->assertJsonPath('0.sets.0.muscle', 'chest')
        ->assertJsonPath('0.sets.0.reps', 8);
});

it('checks off the task that put a workout on the day', function () use ($done) {
    $routine = routine(['exercise_id' => $this->bench->id]);
    $add = fn (string $date) => $this->postJson('/api/items', [
        'title' => 'Workout: Push', 'category_id' => 1, 'scope' => 'day', 'period_key' => $date, 'workout_routine_id' => $routine['id'],
    ])->assertCreated()->json('id');
    $today = $add('2027-01-20');
    $later = $add('2027-01-22');

    lift($routine, [$done(100, 8)]);

    expect(Item::find($today)->status->value)->toBe('done')
        ->and(Item::find($later)->status->value)->toBe('open');

    signIn();
    $this->postJson('/api/items', [
        'title' => 'Theirs', 'category_id' => 1, 'scope' => 'day', 'period_key' => '2027-01-20', 'workout_routine_id' => $routine['id'],
    ])->assertJsonValidationErrors('workout_routine_id');
});
