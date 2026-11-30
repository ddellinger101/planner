<?php

namespace App\Models;

use App\Enums\Routine;
use App\Models\Concerns\BelongsToHousehold;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Auth;

class Habit extends Model
{
    use BelongsToHousehold;

    protected $guarded = [];

    /** Habits are a kind of their own and belong to no category; the column is left from when they did. */
    protected $hidden = ['category_id'];

    protected $attributes = [
        'routine' => 'anytime',
        'target_per_week' => 7,
        'sort' => 0,
    ];

    /** A habit is its owner's alone: to anyone else signed in, it doesn't exist. */
    protected static function booted(): void
    {
        static::addGlobalScope('own', function (Builder $query) {
            if (Auth::hasUser()) {
                $query->where($query->qualifyColumn('user_id'), Auth::id());
            }
        });
    }

    protected function casts(): array
    {
        return [
            'routine' => Routine::class,
            'active_from' => 'date:Y-m-d',
            'active_to' => 'date:Y-m-d',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function checks(): HasMany
    {
        return $this->hasMany(HabitCheck::class);
    }
}
