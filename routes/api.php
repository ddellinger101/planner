<?php

use App\Http\Controllers\Api\BackgroundController;
use App\Http\Controllers\Api\BrainDumpController;
use App\Http\Controllers\Api\EventController;
use App\Http\Controllers\Api\ExerciseController;
use App\Http\Controllers\Api\GoogleController;
use App\Http\Controllers\Api\HabitController;
use App\Http\Controllers\Api\ImportantDateController;
use App\Http\Controllers\Api\ItemController;
use App\Http\Controllers\Api\JournalController;
use App\Http\Controllers\Api\MealController;
use App\Http\Controllers\Api\MeController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\PullUpController;
use App\Http\Controllers\Api\ReminderController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\ReviewController;
use App\Http\Controllers\Api\RewardController;
use App\Http\Controllers\Api\WeightController;
use App\Http\Controllers\Api\WorkoutController;
use App\Http\Controllers\Api\WorkoutRoutineController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/me', [MeController::class, 'show']);
    Route::get('/categories', [MeController::class, 'categories']);
    Route::patch('/categories/{category:slug}', [MeController::class, 'updateCategory']);

    Route::get('/google', [GoogleController::class, 'show']);
    Route::patch('/google', [GoogleController::class, 'update']);
    Route::post('/google/sync', [GoogleController::class, 'sync']);
    Route::post('/google/lists/refresh', [GoogleController::class, 'refreshLists']);
    Route::post('/google/lists/create-missing', [GoogleController::class, 'createMissingLists']);
    Route::patch('/google/lists/{list}', [GoogleController::class, 'updateList'])->whereNumber('list');
    Route::post('/google/calendars/refresh', [GoogleController::class, 'refreshCalendars']);
    Route::patch('/google/calendars/{calendar}', [GoogleController::class, 'updateCalendar'])->whereNumber('calendar');
    Route::patch('/google/shared-calendars/{calendar}', [GoogleController::class, 'updateSharedCalendar'])->whereNumber('calendar');
    Route::apiResource('events', EventController::class)->except('show');

    Route::patch('/me', [MeController::class, 'update']);
    Route::get('/me/background', [BackgroundController::class, 'show']);
    Route::post('/me/background', [BackgroundController::class, 'store']);
    Route::delete('/me/background', [BackgroundController::class, 'destroy']);

    Route::get('/items/overdue', [ItemController::class, 'overdue']);
    Route::get('/items/summary', [ItemController::class, 'summary']);
    Route::apiResource('items', ItemController::class);

    Route::post('/items/{item}/carry', [ReviewController::class, 'carry']);

    Route::get('/reviews/pending', [ReviewController::class, 'pending']);
    Route::post('/reviews', [ReviewController::class, 'store']);

    Route::apiResource('important-dates', ImportantDateController::class)->except('show');

    Route::get('/journal', [JournalController::class, 'index']);
    Route::put('/journal/{periodKey}/{type}', [JournalController::class, 'update']);

    Route::get('/notifications', [NotificationController::class, 'show']);
    Route::patch('/notifications', [NotificationController::class, 'update']);
    Route::post('/notifications/subscriptions', [NotificationController::class, 'subscribe']);
    Route::delete('/notifications/subscriptions', [NotificationController::class, 'unsubscribe']);
    Route::post('/notifications/test', [NotificationController::class, 'test']);
    Route::get('/reminders', [ReminderController::class, 'index']);
    Route::put('/reminders', [ReminderController::class, 'update']);

    Route::get('/meals', [MealController::class, 'index']);
    Route::put('/meals', [MealController::class, 'update']);

    Route::get('/weight', [WeightController::class, 'index']);
    Route::post('/weight', [WeightController::class, 'store']);
    Route::delete('/weight/{entry}', [WeightController::class, 'destroy'])->whereNumber('entry');
    Route::get('/weight/goals', [WeightController::class, 'goals']);
    Route::put('/weight/goals/{periodKey}', [WeightController::class, 'updateGoal']);

    Route::get('/pull-ups', [PullUpController::class, 'index']);
    Route::post('/pull-ups', [PullUpController::class, 'store']);
    Route::delete('/pull-ups/{entry}', [PullUpController::class, 'destroy'])->whereNumber('entry');

    Route::get('/habits/stats', [HabitController::class, 'stats']);
    Route::post('/habits/reorder', [HabitController::class, 'reorder']);
    Route::apiResource('habits', HabitController::class)->except('show');
    Route::put('/habits/{habit}/checks/{date}', [HabitController::class, 'check']);

    Route::get('/brain-dump/planned', [BrainDumpController::class, 'planned']);
    Route::post('/brain-dump/take-back', [BrainDumpController::class, 'takeBack']);
    Route::apiResource('brain-dump', BrainDumpController::class)
        ->except('show')
        ->parameters(['brain-dump' => 'brainDumpItem']);
    Route::post('/brain-dump/{brainDumpItem}/assign', [BrainDumpController::class, 'assign']);

    Route::apiResource('rewards', RewardController::class)->except('show');
    Route::post('/rewards/{reward}/claim', [RewardController::class, 'claim']);

    Route::get('/exercises', [ExerciseController::class, 'index']);
    Route::post('/exercises', [ExerciseController::class, 'store']);
    Route::get('/exercises/suggest', [ExerciseController::class, 'suggest']);
    Route::get('/exercises/{exercise}/alternatives', [ExerciseController::class, 'alternatives'])->whereNumber('exercise');
    Route::apiResource('workout-routines', WorkoutRoutineController::class)
        ->except('show')
        ->parameters(['workout-routines' => 'routine'])
        ->whereNumber('routine');
    Route::apiResource('workouts', WorkoutController::class)->whereNumber('workout');

    Route::get('/reports/routines', [ReportController::class, 'routines']);
    Route::get('/reports/workouts', [ReportController::class, 'workouts']);
    Route::get('/reports/wedding', [ReportController::class, 'wedding']);
    Route::get('/reports/settings', [ReportController::class, 'settings']);
    Route::patch('/reports/settings', [ReportController::class, 'updateSettings']);
});
