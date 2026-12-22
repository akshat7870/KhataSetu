<?php

namespace App\Http\Middleware;

use App\Support\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureActiveTenantUser
{
    public function handle(Request $request, Closure $next): Response
    {
        $authenticatedUser = $request->user();

        if (! $authenticatedUser || ! $authenticatedUser->is_active) {
            return response()->json([
                'message' => 'Your user account is inactive or unauthorized.',
            ], 403);
        }

        $company = $authenticatedUser->company;

        if (! $company || ! $company->is_active) {
            return response()->json([
                'message' => 'Your company account is inactive.',
            ], 403);
        }

        TenantContext::setCompanyId($authenticatedUser->company_id);

        if (
            $authenticatedUser->last_seen_at === null
            || $authenticatedUser->last_seen_at->lt(now()->subMinute())
        ) {
            $authenticatedUser->forceFill(['last_seen_at' => now()])->saveQuietly();
        }

        try {
            return $next($request);
        } finally {
            TenantContext::clear();
        }
    }
}
