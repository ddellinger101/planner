<?php

namespace App\Models;

use App\Services\ExerciseCatalog;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;

/** An exercise from the shared catalog, or one a household added for itself. */
class Exercise extends Model
{
    protected $guarded = [];

    protected $hidden = ['source_id', 'created_at', 'updated_at', 'household_id'];

    protected function casts(): array
    {
        return ['secondary_muscles' => 'array', 'instructions' => 'array'];
    }

    /** Full addresses; the table keeps the catalog's relative paths. */
    protected function images(): Attribute
    {
        return Attribute::get(fn (?string $value) => array_map(
            fn (string $path) => ExerciseCatalog::BASE_URL.'/exercises/'.$path,
            json_decode($value ?? '[]', true) ?? [],
        ));
    }

    /** The catalog plus this household's own. */
    public function scopeVisibleTo(Builder $query, User $user): void
    {
        $query->where(fn ($q) => $q
            ->whereNull('household_id')
            ->orWhere('household_id', $user->household_id));
    }

    /** What belongs in a lifting routine: no stretches, throws or strongman events. */
    public function scopeForLifting(Builder $query): void
    {
        $query->whereIn('category', ['strength', 'powerlifting'])
            ->where(fn ($q) => $q->whereNull('equipment')->orWhere('equipment', '!=', 'foam roll'));
    }
}
