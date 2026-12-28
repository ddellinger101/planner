<?php

namespace App\Models;

use Database\Factories\HouseholdFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Household extends Model
{
    /** @use HasFactory<HouseholdFactory> */
    use HasFactory;

    protected $guarded = [];

    protected function casts(): array
    {
        return ['hidden_categories' => 'array'];
    }

    /**
     * The categories turned off in Settings. What they hold is kept, but left
     * out of every list, count and reminder until they are turned back on.
     *
     * @return array<int, int>
     */
    public function hiddenCategoryIds(): array
    {
        return empty($this->hidden_categories)
            ? []
            : Category::whereIn('slug', $this->hidden_categories)->pluck('id')->all();
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }
}
