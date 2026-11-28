<?php

use App\Services\ExerciseCatalog;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('exercises', function (Blueprint $table) {
            $table->id();
            // Null for the shared catalog; set for an exercise someone added.
            $table->foreignId('household_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('source', 32);
            $table->string('source_id', 100);
            $table->string('name');
            $table->string('category', 40)->nullable();
            $table->string('force', 20)->nullable();
            $table->string('level', 20)->nullable();
            $table->string('mechanic', 20)->nullable();
            $table->string('equipment', 40)->nullable();
            $table->string('muscle', 40);
            $table->json('secondary_muscles')->nullable();
            $table->json('instructions')->nullable();
            $table->json('images')->nullable();
            $table->timestamps();

            $table->unique(['source', 'source_id']);
            $table->index('muscle');
        });

        // What a person plans to do on their push, pull, legs or core day.
        Schema::create('workout_routines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('name', 60);
            $table->string('type', 20);
            // ISO weekdays it repeats on, 1 (Monday) to 7.
            $table->json('weekdays');
            $table->timestamps();
        });

        Schema::create('workout_routine_exercises', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workout_routine_id')->constrained()->cascadeOnDelete();
            $table->foreignId('exercise_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('sort');
            $table->unsignedTinyInteger('sets');
            // Repetitions, or seconds for a hold.
            $table->unsignedSmallInteger('reps');
            $table->string('measure', 10)->default('reps');
            // Pounds offered as the next step up.
            $table->decimal('increment', 4, 1)->default(5);
        });

        // One session at the gym. Unfinished until finished_at is set.
        Schema::create('workouts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('workout_routine_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name', 60);
            $table->string('type', 20);
            $table->date('date');
            $table->dateTime('started_at');
            $table->dateTime('finished_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'date']);
        });

        Schema::create('workout_sets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workout_id')->constrained()->cascadeOnDelete();
            $table->foreignId('exercise_id')->constrained();
            // Which exercise of the session, and which set of that exercise.
            $table->unsignedSmallInteger('position');
            $table->unsignedSmallInteger('number');
            $table->decimal('weight', 6, 1)->nullable();
            $table->unsignedSmallInteger('reps')->nullable();
            $table->string('measure', 10)->default('reps');
            $table->boolean('done')->default(false);

            $table->index(['exercise_id', 'workout_id']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->json('report_settings')->nullable();
        });

        // The catalog ships with the app, so it never depends on an outside server being up.
        app(ExerciseCatalog::class)->importBundled();
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('report_settings'));

        foreach (['workout_sets', 'workouts', 'workout_routine_exercises', 'workout_routines', 'exercises'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
