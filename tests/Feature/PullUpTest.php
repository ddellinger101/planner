<?php

beforeEach(function () {
    $this->travelTo('2027-01-20 17:00:00');
    $this->user = signIn();
});

it('keeps one number of pull-ups per day, and logging again replaces it', function () {
    $this->postJson('/api/pull-ups', ['date' => '2027-01-20', 'reps' => 7])->assertSuccessful();
    $this->postJson('/api/pull-ups', ['date' => '2027-01-18', 'reps' => 0])->assertSuccessful();
    $this->postJson('/api/pull-ups', ['date' => '2027-01-20', 'reps' => 9])->assertSuccessful();

    $this->getJson('/api/pull-ups')
        ->assertJsonCount(2)
        ->assertJsonPath('0.date', '2027-01-18')
        ->assertJsonPath('0.reps', 0)
        ->assertJsonPath('1.reps', 9);
});

it('turns down numbers that make no sense', function (mixed $reps) {
    $this->postJson('/api/pull-ups', ['date' => '2027-01-20', 'reps' => $reps])->assertUnprocessable();
})->with([-1, 201, 4.5, null]);

it('keeps pull-ups to the person who did them', function () {
    $id = $this->postJson('/api/pull-ups', ['date' => '2027-01-20', 'reps' => 7])->json('id');

    signIn($this->user->household);
    $this->getJson('/api/pull-ups')->assertExactJson([]);
    $this->deleteJson("/api/pull-ups/{$id}")->assertNotFound();

    $this->actingAs($this->user)->deleteJson("/api/pull-ups/{$id}")->assertNoContent();
    $this->getJson('/api/pull-ups')->assertExactJson([]);
});

it('starts with a goal of 20 and remembers a new one', function () {
    $this->getJson('/api/reports/settings')
        ->assertJsonPath('pull_ups_target', 20)
        ->assertJsonPath('pull_ups_by', '2027-12-31');

    $this->patchJson('/api/reports/settings', ['pull_ups_target' => 25, 'pull_ups_by' => '2028-06-30'])
        ->assertOk()
        ->assertJsonPath('pull_ups_target', 25)
        ->assertJsonPath('pull_ups_by', '2028-06-30')
        ->assertJsonPath('workouts_target', 4);
    $this->patchJson('/api/reports/settings', ['pull_ups_target' => 0])->assertUnprocessable();
    $this->patchJson('/api/reports/settings', ['pull_ups_by' => 'soon'])->assertUnprocessable();
});
