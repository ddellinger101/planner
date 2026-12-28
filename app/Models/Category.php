<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Category extends Model
{
    /** The sections a household can turn off in Settings, by slug. */
    public const OPTIONAL = ['wedding', 'other'];

    protected $guarded = [];

    protected function casts(): array
    {
        return ['is_brain_dump_only' => 'boolean'];
    }
}
