<?php

namespace App\Enums;

enum BrainDumpBucket: string
{
    case MustDo = 'must_do';
    case CouldDo = 'could_do';
    case Buy = 'buy';
    case Contact = 'contact';

    /** The category pre-selected when an item in this bucket is added to the plan. */
    public function defaultCategorySlug(): string
    {
        return match ($this) {
            self::Buy => 'home',
            default => 'other',
        };
    }
}
