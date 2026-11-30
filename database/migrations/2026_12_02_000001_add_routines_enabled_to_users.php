<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Routines become an option, off to begin with: habits are one list. They are
 * renumbered in the order they were shown in, so the list starts with the
 * morning's. Which routine each belongs to is kept, for turning routines on.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('routines_enabled')->default(false);
        });

        $this->renumber();
    }

    public function renumber(): void
    {
        $order = ['morning' => 0, 'evening' => 1, 'anytime' => 2];

        DB::table('habits')->orderBy('sort')->orderBy('id')->get(['id', 'user_id', 'routine'])
            ->groupBy('user_id')
            ->each(fn ($habits) => $habits
                ->sortBy(fn ($habit) => $order[$habit->routine] ?? 2)
                ->values()
                ->each(fn ($habit, $sort) => DB::table('habits')->where('id', $habit->id)->update(['sort' => $sort])));
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('routines_enabled'));
    }
};
