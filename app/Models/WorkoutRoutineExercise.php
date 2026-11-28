<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WorkoutRoutineExercise extends Model
{
    public $timestamps = false;

    protected $guarded = [];

    protected $hidden = ['workout_routine_id', 'sort'];

    protected function casts(): array
    {
        return ['increment' => 'float'];
    }

    public function exercise(): BelongsTo
    {
        return $this->belongsTo(Exercise::class);
    }
}
