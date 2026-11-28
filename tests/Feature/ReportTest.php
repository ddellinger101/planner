<?php

use App\Models\Category;
use App\Models\Habit;

beforeEach(function () {
    $this->travelTo('2027-01-20 17:00:00');
    $this->user = signIn();
});

it('reports habits with the days they were done, and routine tasks by day', function () {
    $habit = Habit::create(['user_id' => $this->user->id, 'title' => 'Floss', 'active_from' => '2027-01-01', 'routine' => 'evening']);
    foreach (['2027-01-04', '2027-01-18'] as $date) {
        $habit->checks()->create(['date' => $date]);
    }
    $task = fn (string $title) => $this->postJson('/api/items', [
        'title' => $title, 'category_id' => Category::value('id'), 'scope' => 'day', 'period_key' => '2027-01-18',
        'routine' => 'morning', 'assignee_user_id' => $this->user->id,
    ])->assertCreated()->json('id');
    $task('Bed');
    $this->patchJson('/api/items/'.$task('Dishes'), ['status' => 'done'])->assertOk();
    $this->patchJson('/api/items/'.$task('Gone'), ['status' => 'dropped'])->assertOk();

    $this->getJson('/api/reports/routines?from=2027-01-10&to=2027-01-20')
        ->assertOk()
        ->assertJsonPath('habits.0.done', ['2027-01-18'])
        ->assertJsonPath('habits.0.routine', 'evening')
        ->assertJsonPath('tasks', [['date' => '2027-01-18', 'routine' => 'morning', 'total' => 2, 'done' => 1]]);
    $this->getJson('/api/reports/routines?to=2027-01-20')->assertJsonCount(2, 'habits.0.done');

    signIn($this->user->household);
    $this->getJson('/api/reports/routines?to=2027-01-20')->assertExactJson(['habits' => [], 'tasks' => []]);
});

it('remembers report targets', function () {
    $this->getJson('/api/reports/settings')->assertExactJson(['full_days_target' => 3, 'workouts_target' => 4, 'every_habit' => true]);
    $this->patchJson('/api/reports/settings', ['full_days_target' => 5])->assertOk();
    $this->getJson('/api/reports/settings')->assertJsonPath('full_days_target', 5)->assertJsonPath('workouts_target', 4);
    $this->patchJson('/api/reports/settings', ['full_days_target' => 8])->assertUnprocessable();
});
