<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Support\AuditLogger;
use App\Support\RolesAndPermissions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Spatie\Permission\PermissionRegistrar;

final class UserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        Gate::authorize('users.view');

        $query = User::query()->with(['roles', 'permissions', 'commercialZone:id,name', 'serviceLocation:id,name', 'project:id,title']);

        if ($request->boolean('with_archived')) {
            $query->withTrashed();
        } elseif ($request->boolean('only_archived')) {
            $query->onlyTrashed();
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search): void {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if ($role = (string) $request->query('role', '')) {
            $query->whereHas('roles', fn ($q) => $q->where('name', $role));
        }

        $perPage = min(max((int) $request->query('per_page', 15), 1), 100);
        $users = $query->orderByDesc('created_at')->paginate($perPage);

        return UserResource::collection($users)->response();
    }

    public function store(Request $request): JsonResponse
    {
        Gate::authorize('users.create');

        $validRoles = array_keys(RolesAndPermissions::roleLabels());

        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:180', Rule::unique('users', 'email')],
            'phone' => ['nullable', 'string', 'max:40'],
            'job_title' => ['nullable', 'string', 'max:120'],
            'commercial_zone_id' => ['nullable', 'integer', 'exists:commercial_zones,id'],
            'service_location_id' => ['nullable', 'integer', 'exists:service_locations,id'],
            'project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'locale' => ['nullable', Rule::in(['fr', 'en'])],
            'is_active' => ['nullable', 'boolean'],
            'password' => ['required', Password::min(10)->mixedCase()->numbers()->symbols()],
            'roles' => ['required', 'array', 'min:1'],
            'roles.*' => ['string', Rule::in($validRoles)],
            'direct_permissions' => ['nullable', 'array'],
            'direct_permissions.*' => ['string', 'exists:permissions,name'],
        ]);

        $user = User::query()->create([
            'name' => $data['name'],
            'email' => $data['email'],
            'phone' => $data['phone'] ?? null,
            'job_title' => $data['job_title'] ?? null,
            'commercial_zone_id' => $data['commercial_zone_id'] ?? null,
            'service_location_id' => $data['service_location_id'] ?? null,
            'project_id' => $data['project_id'] ?? null,
            'locale' => $data['locale'] ?? 'fr',
            'is_active' => $data['is_active'] ?? true,
            'password' => $data['password'],
        ]);

        $user->syncRoles($data['roles']);

        $directPermissions = array_values(array_unique($data['direct_permissions'] ?? []));
        if ($directPermissions !== []) {
            $user->syncPermissions($directPermissions);
            app(PermissionRegistrar::class)->forgetCachedPermissions();
        }

        AuditLogger::log('user_created', 'Création compte utilisateur', $user, $request->user(), [
            'roles' => $data['roles'],
            'direct_permissions' => $directPermissions,
            'commercial_zone_id' => $user->commercial_zone_id,
            'service_location_id' => $user->service_location_id,
            'project_id' => $user->project_id,
        ], $request, 'users');

        return (new UserResource($user->load(['roles', 'permissions', 'commercialZone:id,name', 'serviceLocation:id,name', 'project:id,title'])))
            ->response()
            ->setStatusCode(201);
    }

    public function show(int $id): JsonResponse
    {
        Gate::authorize('users.view');

        $user = User::withTrashed()->with(['roles', 'permissions', 'commercialZone:id,name', 'serviceLocation:id,name', 'project:id,title'])->findOrFail($id);

        return response()->json([
            'data' => new UserResource($user),
        ]);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        Gate::authorize('users.update');

        $user = User::query()->findOrFail($id);
        $validRoles = array_keys(RolesAndPermissions::roleLabels());

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'email' => ['sometimes', 'email', 'max:180', Rule::unique('users', 'email')->ignore($user->id)],
            'phone' => ['nullable', 'string', 'max:40'],
            'job_title' => ['nullable', 'string', 'max:120'],
            'commercial_zone_id' => ['nullable', 'integer', 'exists:commercial_zones,id'],
            'service_location_id' => ['nullable', 'integer', 'exists:service_locations,id'],
            'project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'locale' => ['sometimes', Rule::in(['fr', 'en'])],
            'is_active' => ['sometimes', 'boolean'],
            'password' => ['nullable', Password::min(10)->mixedCase()->numbers()->symbols()],
            'roles' => ['sometimes', 'array', 'min:1'],
            'roles.*' => ['string', Rule::in($validRoles)],
            'direct_permissions' => ['sometimes', 'array'],
            'direct_permissions.*' => ['string', 'exists:permissions,name'],
        ]);

        $roles = $data['roles'] ?? null;
        $hasDirectPermissions = array_key_exists('direct_permissions', $data);
        $directPermissions = $hasDirectPermissions ? array_values(array_unique($data['direct_permissions'])) : null;
        unset($data['roles'], $data['direct_permissions']);

        if (empty($data['password'])) {
            unset($data['password']);
        }

        $oldRoles = $user->getRoleNames()->values()->all();
        $oldDirectPermissions = $user->getDirectPermissions()->pluck('name')->values()->all();
        $oldAssignments = [
            'commercial_zone_id' => $user->commercial_zone_id,
            'service_location_id' => $user->service_location_id,
            'project_id' => $user->project_id,
        ];

        $user->update($data);

        if (is_array($roles)) {
            $user->syncRoles($roles);
        }

        if ($hasDirectPermissions && is_array($directPermissions)) {
            $user->syncPermissions($directPermissions);
            app(PermissionRegistrar::class)->forgetCachedPermissions();
        }

        $freshUser = $user->fresh(['roles', 'permissions', 'commercialZone:id,name', 'serviceLocation:id,name', 'project:id,title']) ?? $user;

        AuditLogger::log('user_updated', 'Modification compte utilisateur', $freshUser, $request->user(), [
            'old_roles' => $oldRoles,
            'new_roles' => $freshUser->getRoleNames()->values()->all(),
            'old_direct_permissions' => $oldDirectPermissions,
            'new_direct_permissions' => $freshUser->getDirectPermissions()->pluck('name')->values()->all(),
            'old_assignments' => $oldAssignments,
            'new_assignments' => [
                'commercial_zone_id' => $freshUser->commercial_zone_id,
                'service_location_id' => $freshUser->service_location_id,
                'project_id' => $freshUser->project_id,
            ],
        ], $request, 'users');

        return response()->json([
            'data' => new UserResource($freshUser),
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        Gate::authorize('users.archive');

        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ], [
            'reason.required' => __('auth_djk.archive_reason_required'),
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $user = User::query()->findOrFail($id);

        if ($user->id === $actor->id) {
            return response()->json([
                'message' => __('auth_djk.cannot_archive_self'),
            ], 422);
        }

        $user->forceFill(['is_active' => false])->save();
        $user->archive($data['reason'], $actor);

        AuditLogger::log('user_archived', 'Archivage logique utilisateur', $user, $actor, [
            'reason' => $data['reason'],
        ], $request, 'users');

        return response()->json([
            'message' => __('auth_djk.user_archived'),
        ]);
    }

    public function restore(Request $request, int $id): JsonResponse
    {
        Gate::authorize('users.restore');

        $user = User::onlyTrashed()->findOrFail($id);
        $user->restoreArchive($request->user());
        $user->forceFill(['is_active' => true])->save();

        AuditLogger::log('user_restored', 'Restauration utilisateur archivé', $user, $request->user(), [], $request, 'users');

        return response()->json([
            'message' => __('auth_djk.user_restored'),
            'data' => new UserResource($user->load('roles', 'permissions')),
        ]);
    }

    public function resetTwoFactor(Request $request, int $id): JsonResponse
    {
        Gate::authorize('users.reset_2fa');

        $user = User::query()->findOrFail($id);
        $user->forceFill([
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
            'two_factor_confirmed_at' => null,
        ])->save();

        AuditLogger::log('user_2fa_reset', 'Réinitialisation 2FA par administrateur', $user, $request->user(), [], $request, 'auth');

        return response()->json([
            'message' => __('auth_djk.two_factor_reset'),
        ]);
    }
}
