<?php

namespace App\Http\Middleware;

use App\Enums\UserRole;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserPermission
{
    public function handle(Request $request, Closure $next, string $requiredPermission): Response
    {
        $authenticatedUser = $request->user();

        if (! $authenticatedUser) {
            return response()->json([
                'message' => 'Authentication is required.',
            ], 401);
        }

        if ($authenticatedUser->hasRole(UserRole::Admin)) {
            return $next($request);
        }

        if (! $authenticatedUser->hasPermission($requiredPermission)) {
            return response()->json([
                'message' => "Missing required permission: {$requiredPermission}.",
            ], 403);
        }

        return $next($request);
    }
}
