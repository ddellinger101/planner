<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // "theme" for the theme's own colors.
            $table->string('palette', 20)->default('theme');
            // The picture behind My Theme, and the name of the photo uploaded for it.
            $table->string('background', 20)->default('hills');
            $table->string('background_photo', 60)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn(['palette', 'background', 'background_photo']));
    }
};
