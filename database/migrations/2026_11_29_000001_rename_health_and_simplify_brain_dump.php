<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Health becomes Personal, and the Brain Dump goes from ten boxes to four.
 * What the old box said about an item that the new one doesn't is kept: its
 * category for Add to Plan, and whether a contact was a call or an email.
 */
return new class extends Migration
{
    private const BUCKETS = [
        'should_do' => 'could_do',
        'other' => 'could_do',
        'health_habits' => 'could_do',
        'kids_stuff' => 'could_do',
        'only_4_you' => 'could_do',
        'call' => 'contact',
        'email' => 'contact',
    ];

    private const CATEGORIES = [
        'health_habits' => 'health',
        'kids_stuff' => 'family',
        'only_4_you' => 'only-4-you',
    ];

    public function up(): void
    {
        DB::table('categories')->where('slug', 'health')->update(['name' => 'Personal', 'icon' => 'user-round']);

        Schema::table('brain_dump_items', function (Blueprint $table) {
            $table->foreignId('category_id')->nullable()->constrained()->nullOnDelete();
        });

        $this->sortIntoNewBoxes();
    }

    public function sortIntoNewBoxes(): void
    {
        foreach (self::CATEGORIES as $bucket => $slug) {
            DB::table('brain_dump_items')->where('bucket', $bucket)->update([
                'category_id' => DB::table('categories')->where('slug', $slug)->value('id'),
            ]);
        }

        foreach (['call' => 'Call: ', 'email' => 'Email: '] as $bucket => $prefix) {
            // Items already in the plan, and Google's own titles, are left as they are.
            $items = DB::table('brain_dump_items')
                ->where('bucket', $bucket)
                ->whereNull('assigned_item_id')
                ->whereNull('google_task_id')
                ->get(['id', 'title']);

            foreach ($items as $item) {
                if (! preg_match('/\b(call|e-?mail|phone|text|message)/i', $item->title)) {
                    DB::table('brain_dump_items')->where('id', $item->id)
                        ->update(['title' => mb_substr($prefix.$item->title, 0, 255)]);
                }
            }
        }

        foreach (self::BUCKETS as $old => $new) {
            DB::table('brain_dump_items')->where('bucket', $old)->update(['bucket' => $new]);
        }
    }

    public function down(): void
    {
        DB::table('categories')->where('slug', 'health')->update(['name' => 'Health', 'icon' => 'heart-pulse']);
        DB::table('brain_dump_items')->where('bucket', 'contact')->update(['bucket' => 'call']);

        Schema::table('brain_dump_items', fn (Blueprint $table) => $table->dropConstrainedForeignId('category_id'));
    }
};
