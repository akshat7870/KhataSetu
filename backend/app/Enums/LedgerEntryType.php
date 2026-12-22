<?php

namespace App\Enums;

enum LedgerEntryType: string
{
    case Debit = 'debit';
    case Credit = 'credit';

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_map(
            static fn (self $entryType): string => $entryType->value,
            self::cases()
        );
    }
}
