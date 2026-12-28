<?php

namespace App\Models\Concerns;

use App\Models\Household;
use Illuminate\Database\Eloquent\Builder;

/** For rows filed under a category, which a household can turn off in Settings. */
trait HasHideableCategory
{
    /** Leave out what is in a category the household has turned off. */
    public function scopeInShownCategories(Builder $query, ?Household $household): void
    {
        $hidden = $household?->hiddenCategoryIds() ?? [];

        if ($hidden !== []) {
            $query->where(fn (Builder $q) => $q->whereNull('category_id')->orWhereNotIn('category_id', $hidden));
        }
    }
}
