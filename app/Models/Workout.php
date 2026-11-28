<?php

namespace App\Models;

use App\Enums\WorkoutType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Workout extends Model
{
    protected $guarded = [];

    protected $hidden = ['created_at', 'updated_at'];

    protected function casts(): array
    {
        return [
            'type' => WorkoutType::class,
            'date' => 'date:Y-m-d',
            'started_at' => 'datetime',
            'finished_at' => 'datetime',
        ];
    }

    public function sets(): HasMany
    {
        return $this->hasMany(WorkoutSet::class)->orderBy('position')->orderBy('number');
    }

    /** Minutes spent, unless it was evidently left open and finished much later. */
    public function minutes(): ?int
    {
        $minutes = $this->finished_at ? (int) round($this->started_at->diffInMinutes($this->finished_at)) : null;

        return $minutes !== null && $minutes <= 240 ? $minutes : null;
    }
}
