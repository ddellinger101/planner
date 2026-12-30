<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** The most pull-ups one person did in a single set on one day. */
class PullUpEntry extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'date' => 'date:Y-m-d',
            'reps' => 'integer',
        ];
    }
}
