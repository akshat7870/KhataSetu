<?php

namespace App\Support;

use Illuminate\Support\Facades\Auth;

class TenantContext
{
    private static ?int $activeCompanyId = null;

    public static function setCompanyId(?int $companyId): void
    {
        self::$activeCompanyId = $companyId;
    }

    public static function getCompanyId(): ?int
    {
        return self::$activeCompanyId;
    }

    public static function hasCompanyId(): bool
    {
        return self::$activeCompanyId !== null;
    }

    public static function clear(): void
    {
        self::$activeCompanyId = null;
    }

    /**
     * Resolve the active tenant company_id from explicit context or an already-loaded user.
     * Using Auth::hasUser() avoids triggering recursive user queries during authentication.
     */
    public static function resolveActiveCompanyId(): ?int
    {
        if (self::$activeCompanyId !== null) {
            return self::$activeCompanyId;
        }

        if (Auth::hasUser()) {
            $authenticatedUser = Auth::user();

            return $authenticatedUser?->company_id !== null
                ? (int) $authenticatedUser->company_id
                : null;
        }

        return null;
    }

    public static function runAsCompany(int $companyId, callable $callback): mixed
    {
        $previousCompanyId = self::$activeCompanyId;
        self::$activeCompanyId = $companyId;

        try {
            return $callback();
        } finally {
            self::$activeCompanyId = $previousCompanyId;
        }
    }
}
