<?php

namespace App\Models;

use App\Enums\WorkoutType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WorkoutRoutine extends Model
{
    protected $guarded = [];

    protected $hidden = ['created_at', 'updated_at'];

    protected function casts(): array
    {
        return ['type' => WorkoutType::class, 'weekdays' => 'array'];
    }

    public function slots(): HasMany
    {
        return $this->hasMany(WorkoutRoutineExercise::class)->orderBy('sort');
    }
}
