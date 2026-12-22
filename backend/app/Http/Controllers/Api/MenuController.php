<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Support\MenuRegistry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MenuController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $authenticatedUser = $request->user();

        return response()->json([
            'role' => $authenticatedUser->role?->value ?? $authenticatedUser->role,
            'permissions' => $authenticatedUser->permissions ?? [],
            'menus' => MenuRegistry::menusForUser($authenticatedUser),
        ]);
    }
}
