<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthService
{
    public function __construct(
        private readonly AuditLogService $auditLogService
    ) {}

    /**
     * @return array{token: string, token_type: string, user: User}
     */
    public function login(string $email, string $password, string $deviceName = 'api-token'): array
    {
        $user = User::query()
            ->with('company')
            ->where('email', $email)
            ->first();

        if (! $user || ! Hash::check($password, $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        if (! $user->is_active) {
            throw new AuthorizationException('Your user account has been deactivated.');
        }

        if (! $user->company || ! $user->company->is_active) {
            throw new AuthorizationException('Your company account is inactive.');
        }

        $plainTextToken = $user->createToken($deviceName)->plainTextToken;

        $user->is_online = true;
        $user->last_seen_at = now();
        $user->save();

        $this->auditLogService->record(
            action: 'auth.login',
            auditable: $user,
            newValues: ['device_name' => $deviceName],
            companyId: $user->company_id,
            userId: $user->id
        );

        return [
            'token' => $plainTextToken,
            'token_type' => 'Bearer',
            'user' => $user,
        ];
    }

    public function logout(User $authenticatedUser): void
    {
        $currentAccessToken = $authenticatedUser->currentAccessToken();

        if ($currentAccessToken !== null) {
            $currentAccessToken->delete();
        }

        $authenticatedUser->is_online = false;
        $authenticatedUser->last_seen_at = now();
        $authenticatedUser->save();

        $this->auditLogService->record(
            action: 'auth.logout',
            auditable: $authenticatedUser,
            companyId: $authenticatedUser->company_id,
            userId: $authenticatedUser->id
        );
    }

    public function updateProfile(User $authenticatedUser, array $payload): User
    {
        $normalizedNewEmail = array_key_exists('email', $payload)
            ? strtolower(trim((string) $payload['email']))
            : null;
        $isChangingEmail = $normalizedNewEmail !== null
            && $normalizedNewEmail !== strtolower($authenticatedUser->email);
        $isChangingPassword = ! empty($payload['new_password']);

        if ($isChangingEmail || $isChangingPassword) {
            if (! Hash::check((string) ($payload['current_password'] ?? ''), $authenticatedUser->password)) {
                throw ValidationException::withMessages([
                    'current_password' => ['Your current password is incorrect.'],
                ]);
            }
        }

        $previousDetails = $authenticatedUser->only(['name', 'email', 'phone']);

        if (array_key_exists('name', $payload)) {
            $authenticatedUser->name = $payload['name'];
        }

        if ($isChangingEmail && $normalizedNewEmail !== null) {
            $authenticatedUser->email = $normalizedNewEmail;
        }

        if (array_key_exists('phone', $payload)) {
            $authenticatedUser->phone = $payload['phone'];
        }

        if ($isChangingPassword) {
            $authenticatedUser->password = $payload['new_password'];
        }

        $authenticatedUser->save();

        $this->auditLogService->record(
            action: 'profile.updated',
            auditable: $authenticatedUser,
            oldValues: $previousDetails,
            newValues: $authenticatedUser->only(['name', 'email', 'phone']),
            companyId: $authenticatedUser->company_id,
            userId: $authenticatedUser->id
        );

        return $authenticatedUser->load('company');
    }

    public function updatePresence(User $authenticatedUser, bool $isOnline): User
    {
        $authenticatedUser->is_online = $isOnline;
        $authenticatedUser->last_seen_at = now();
        $authenticatedUser->save();

        return $authenticatedUser->load('company');
    }
}
