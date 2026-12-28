<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// A reward can be written down before it is assigned to any tasks. Until then it has no deadline.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rewards', fn (Blueprint $table) => $table->dateTime('deadline')->nullable()->change());
    }

    public function down(): void
    {
        DB::table('rewards')->whereNull('deadline')->update(['deadline' => now()->addWeek()]);

        Schema::table('rewards', fn (Blueprint $table) => $table->dateTime('deadline')->nullable(false)->change());
    }
};
