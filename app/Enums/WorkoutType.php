<?php

namespace App\Enums;

enum WorkoutType: string
{
    case Push = 'push';
    case Pull = 'pull';
    case Legs = 'legs';
    case Core = 'core';
    case Other = 'other';

    /** @return list<string> the muscles a day like this trains; empty means any */
    public function muscles(): array
    {
        return match ($this) {
            self::Push => ['chest', 'shoulders', 'triceps'],
            self::Pull => ['lats', 'middle back', 'traps', 'biceps', 'forearms', 'lower back'],
            self::Legs => ['quadriceps', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'],
            self::Core => ['abdominals', 'lower back'],
            self::Other => [],
        };
    }

    /** @return list<string> the muscle of each slot in a suggested routine, in order */
    public function template(): array
    {
        return match ($this) {
            self::Push => ['chest', 'shoulders', 'chest', 'triceps', 'shoulders', 'triceps'],
            self::Pull => ['lats', 'middle back', 'lats', 'traps', 'biceps', 'biceps'],
            self::Legs => ['quadriceps', 'hamstrings', 'glutes', 'quadriceps', 'calves', 'abductors'],
            self::Core => ['abdominals', 'abdominals', 'abdominals', 'lower back', 'abdominals'],
            self::Other => ['chest', 'lats', 'quadriceps', 'shoulders', 'hamstrings', 'abdominals'],
        };
    }
}
