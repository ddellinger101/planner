<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** When one person wants to hear about one task or event. */
class Reminder extends Model
{
    protected $guarded = [];

    protected $hidden = ['user_id', 'created_at', 'updated_at'];

    protected function casts(): array
    {
        return [
            'date' => 'date:Y-m-d',
            'minutes' => 'integer',
        ];
    }
}
