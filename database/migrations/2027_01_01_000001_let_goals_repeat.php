<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('items', function (Blueprint $table) {
            // "quarter", "month" or "week": a goal to meet once in each of those within its period.
            $table->string('repeats_every', 10)->nullable()->after('recurrence_rule');
        });
    }

    public function down(): void
    {
        Schema::table('items', fn (Blueprint $table) => $table->dropColumn('repeats_every'));
    }
};
