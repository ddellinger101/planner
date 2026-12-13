<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * The "Other" category becomes "Wedding". Whatever was filed under Other
 * wasn't a wedding task, so it moves to Home first, along with Brain Dump
 * suggestions, important dates and the Google list that pointed at Other.
 */
return new class extends Migration
{
    public function up(): void
    {
        $other = DB::table('categories')->where('slug', 'other')->value('id');
        $home = DB::table('categories')->where('slug', 'home')->value('id');

        if ($other === null) {
            return;
        }

        if ($home !== null) {
            // Day tasks already in Google move to the Home list on their next push.
            DB::table('items')->where('category_id', $other)->where('scope', 'day')->whereNotNull('google_task_id')
                ->update(['sync_state' => 'dirty']);
            DB::table('items')->where('category_id', $other)->update(['category_id' => $home]);
            DB::table('brain_dump_items')->where('category_id', $other)->update(['category_id' => $home]);
            DB::table('important_dates')->where('category_id', $other)->update(['category_id' => $home]);

            // A Google list mapped to Other serves Home instead, unless that
            // account already has a Home list; then it is left unmapped.
            foreach (DB::table('google_task_lists')->where('category_id', $other)->get() as $list) {
                $hasHome = DB::table('google_task_lists')
                    ->where('google_account_id', $list->google_account_id)
                    ->where('category_id', $home)
                    ->exists();

                DB::table('google_task_lists')->where('id', $list->id)
                    ->update(['category_id' => $hasHome ? null : $home]);
            }
        }

        DB::table('categories')->where('id', $other)->update([
            'slug' => 'wedding',
            'name' => 'Wedding',
            'color' => '#c2409f',
            'icon' => 'gem',
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        DB::table('categories')->where('slug', 'wedding')->update([
            'slug' => 'other',
            'name' => 'Other',
            'color' => '#64748b',
            'icon' => 'list-todo',
        ]);
    }
};
