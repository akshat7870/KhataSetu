<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\UpdatePresenceRequest;
use App\Http\Requests\UpdateProfileRequest;
use App\Services\AuthService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuthController extends Controller
{
    public function __construct(
        private readonly AuthService $authService
    ) {}

    public function login(LoginRequest $request): JsonResponse
    {
        try {
            $loginResult = $this->authService->login(
                email: $request->validated('email'),
                password: $request->validated('password'),
                deviceName: $request->validated('device_name') ?? 'api-token'
            );
        } catch (AuthorizationException $exception) {
            return response()->json([
                'message' => $exception->getMessage(),
            ], 403);
        }

        return response()->json([
            'message' => 'Login successful.',
            'token' => $loginResult['token'],
            'token_type' => $loginResult['token_type'],
            'user' => $loginResult['user'],
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $this->authService->logout($request->user());

        return response()->json([
            'message' => 'Logged out successfully.',
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'user' => $request->user()->load('company'),
        ]);
    }

    public function updateProfile(UpdateProfileRequest $request): JsonResponse
    {
        $updatedUser = $this->authService->updateProfile(
            authenticatedUser: $request->user(),
            payload: $request->validated()
        );

        return response()->json([
            'message' => 'Profile updated successfully.',
            'user' => $updatedUser,
        ]);
    }

    public function updatePresence(UpdatePresenceRequest $request): JsonResponse
    {
        $updatedUser = $this->authService->updatePresence(
            authenticatedUser: $request->user(),
            isOnline: (bool) $request->validated('is_online')
        );

        return response()->json([
            'message' => 'Status updated successfully.',
            'user' => $updatedUser,
        ]);
    }
}
