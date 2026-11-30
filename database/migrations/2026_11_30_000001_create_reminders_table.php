<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // What one person chose for one task or event. Without a row, a task
        // follows their settings and an event has no reminder.
        Schema::create('reminders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('item_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('event_id')->nullable()->constrained()->cascadeOnDelete();
            // The day it was set for: an event can last several.
            $table->date('date');
            // "off", "before" (so many minutes ahead) or "at" (a time of day).
            $table->string('mode', 10);
            $table->unsignedSmallInteger('minutes')->nullable();
            $table->string('time', 5)->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'item_id']);
            $table->unique(['user_id', 'event_id']);
        });

        // A task that stands for a workout, checked off when that workout is finished.
        Schema::table('items', function (Blueprint $table) {
            $table->foreignId('workout_routine_id')->nullable()->constrained()->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('items', fn (Blueprint $table) => $table->dropConstrainedForeignId('workout_routine_id'));
        Schema::dropIfExists('reminders');
    }
};
