<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Wedding and Other become sections a household can turn off in Settings.
 * Other comes back as a category of its own, and Wedding starts out off for
 * the households there are: it's on hold for a few months.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('households', function (Blueprint $table) {
            // Slugs of the categories turned off; null means none.
            $table->json('hidden_categories')->nullable();
        });

        DB::table('households')->update(['hidden_categories' => json_encode(['wedding'])]);

        if (DB::table('categories')->where('slug', 'other')->exists()) {
            return;
        }

        $other = DB::table('categories')->insertGetId([
            'slug' => 'other',
            'name' => 'Other',
            'color' => '#64748b',
            'icon' => 'list-todo',
            'sort' => DB::table('categories')->max('sort') + 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // A Google list named Other that was unlinked when the category went
        // away is linked again, one per account.
        DB::table('google_task_lists')->whereNull('category_id')->orderBy('id')->get()
            ->filter(fn ($list) => strtolower(trim($list->title)) === 'other')
            ->unique('google_account_id')
            ->each(fn ($list) => DB::table('google_task_lists')->where('id', $list->id)->update(['category_id' => $other]));
    }

    public function down(): void
    {
        $other = DB::table('categories')->where('slug', 'other')->value('id');
        $home = DB::table('categories')->where('slug', 'home')->value('id');

        foreach (['items', 'brain_dump_items', 'important_dates'] as $table) {
            DB::table($table)->where('category_id', $other)->update(['category_id' => $home]);
        }

        DB::table('google_task_lists')->where('category_id', $other)->update(['category_id' => null]);
        DB::table('categories')->where('id', $other)->delete();

        Schema::table('households', fn (Blueprint $table) => $table->dropColumn('hidden_categories'));
    }
};
