<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AccessProfile;
use App\Models\User;
use App\Models\UserProfile;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * ============================================================================
 * TAP TERMINAL - USERCONTROLLER (USUARIOS)
 * ============================================================================
 *
 * Archivo: backend/app/Http/Controllers/Api/UserController.php
 *
 * Endpoints (todos protegidos con auth:sanctum y la sección SEC-USERS):
 *   GET    /api/users        -> index():   lista los usuarios
 *   POST   /api/users        -> store():   crea un usuario
 *   GET    /api/users/{id}   -> show():    detalle de un usuario
 *   PUT    /api/users/{id}   -> update():  edita un usuario
 *   DELETE /api/users/{id}   -> destroy(): elimina un usuario
 *
 * Reglas del examen que cubre:
 *   - Código de usuario generado automáticamente (USR-000001, USR-000002...).
 *   - Correo único y requerido; teléfono opcional con código de país.
 *   - Fotografía de perfil requerida al crear (JPG, PNG o WEBP, máx. 2 MB).
 *   - Contraseña cifrada con Hash::make.
 *   - Cada usuario tiene al menos un perfil de autorización.
 */
class UserController extends Controller
{
    // ------------------------------------------------------------------
    // LISTAR Y CONSULTAR
    // ------------------------------------------------------------------

    /**
     * Lista todos los usuarios (los más recientes primero), cada uno con sus
     * perfiles de autorización.
     */
    public function index(): JsonResponse
    {
        $users = User::query()->latest()->get();

        $users->each(function ($user) {
            $user->setAttribute('profiles', $this->getUserProfiles($user));
        });

        return response()->json([
            'message' => 'Usuarios obtenidos correctamente.',
            'data'    => $users,
        ], 200);
    }

    /**
     * Devuelve un usuario con sus perfiles. Si no existe, Laravel responde 404.
     */
    public function show(string $id): JsonResponse
    {
        $user = User::findOrFail($id);

        $user->setAttribute('profiles', $this->getUserProfiles($user));

        return response()->json([
            'message' => 'Usuario obtenido correctamente.',
            'data'    => $user,
        ], 200);
    }

    // ------------------------------------------------------------------
    // CREAR
    // ------------------------------------------------------------------

    /**
     * Crea un usuario nuevo.
     *
     * Recibe (multipart/form-data): name, email, phone (opcional), password,
     * profile_photo (imagen) y profile_ids[] (perfiles de autorización).
     */
    public function store(Request $request): JsonResponse
    {
        // Correo sin espacios y en minúsculas, antes de validar y guardar.
        $this->normalizeEmail($request);

        $validated = $request->validate([
            'name'          => ['required', 'string', 'max:255'],
            'email'         => ['required', 'email', 'max:255'],
            // Teléfono opcional: "+" y de 8 a 15 dígitos (ej. +523141234567).
            'phone'         => ['nullable', 'string', 'regex:/^\+[1-9]\d{7,14}$/'],
            'password'      => ['required', 'string', 'min:8'],
            'profile_photo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'profile_ids'   => ['required', 'array', 'min:1'],
            'profile_ids.*' => ['required', 'string'],
        ]);

        $profileIds = $this->uniqueProfileIds($validated['profile_ids']);

        if (! $this->allProfilesExist($profileIds)) {
            return $this->missingProfilesResponse();
        }

        if (User::where('email', $validated['email'])->exists()) {
            return $this->duplicateEmailResponse();
        }

        // NOTA: el código se calcula leyendo el último usuario creado. Es
        // sencillo y suficiente para este examen; en un sistema con muchas
        // altas simultáneas convendría un contador atómico en MongoDB.
        $code = $this->nextUserCode();

        // La foto se guarda en storage/app/public/profile-photos.
        $profilePhotoPath = $request
            ->file('profile_photo')
            ->store('profile-photos', 'public');

        $user = User::create([
            'code'          => $code,
            'name'          => $validated['name'],
            'email'         => $validated['email'],
            'phone'         => $validated['phone'] ?? null,
            'profile_photo' => $profilePhotoPath,
            'password'      => Hash::make($validated['password']),
        ]);

        $this->syncUserProfiles($user, $profileIds->all());

        $user->setAttribute('profiles', $this->getUserProfiles($user));

        return response()->json([
            'message' => 'Usuario creado correctamente.',
            'data'    => $user,
        ], 201);
    }

    // ------------------------------------------------------------------
    // EDITAR
    // ------------------------------------------------------------------

    /**
     * Edita un usuario existente.
     *
     * La contraseña y la fotografía son opcionales: si no se envían, se
     * conservan las actuales.
     */
    public function update(Request $request, string $id): JsonResponse
    {
        $user = User::findOrFail($id);

        $this->normalizeEmail($request);

        $validated = $request->validate([
            'name'          => ['required', 'string', 'max:255'],
            'email'         => ['required', 'email', 'max:255'],
            'phone'         => ['nullable', 'string', 'regex:/^\+[1-9]\d{7,14}$/'],
            'password'      => ['nullable', 'string', 'min:8'],
            'profile_photo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'profile_ids'   => ['required', 'array', 'min:1'],
            'profile_ids.*' => ['required', 'string'],
        ]);

        $profileIds = $this->uniqueProfileIds($validated['profile_ids']);

        if (! $this->allProfilesExist($profileIds)) {
            return $this->missingProfilesResponse();
        }

        // El correo no puede pertenecer a OTRO usuario (el propio sí se permite).
        $emailInUse = User::where('email', $validated['email'])
            ->where('_id', '!=', $user->getKey())
            ->exists();

        if ($emailInUse) {
            return $this->duplicateEmailResponse();
        }

        $user->name  = $validated['name'];
        $user->email = $validated['email'];
        $user->phone = $validated['phone'] ?? null;

        // Solo se cambia la contraseña si se escribió una nueva.
        if (! empty($validated['password'])) {
            $user->password = Hash::make($validated['password']);
        }

        // Si llegó una foto nueva, se borra la anterior y se guarda la nueva.
        if ($request->hasFile('profile_photo')) {
            if (! empty($user->profile_photo)) {
                Storage::disk('public')->delete($user->profile_photo);
            }

            $user->profile_photo = $request
                ->file('profile_photo')
                ->store('profile-photos', 'public');
        }

        $user->save();

        $this->syncUserProfiles($user, $profileIds->all());

        $user->setAttribute('profiles', $this->getUserProfiles($user));

        return response()->json([
            'message' => 'Usuario actualizado correctamente.',
            'data'    => $user,
        ], 200);
    }

    // ------------------------------------------------------------------
    // ELIMINAR
    // ------------------------------------------------------------------

    /**
     * Elimina un usuario junto con su fotografía y sus asignaciones de perfil.
     */
    public function destroy(string $id): JsonResponse
    {
        $user = User::findOrFail($id);

        if (! empty($user->profile_photo)) {
            Storage::disk('public')->delete($user->profile_photo);
        }

        $user->userProfiles()->delete();
        $user->delete();

        return response()->json([
            'message' => 'Usuario eliminado correctamente.',
        ], 200);
    }

    // ------------------------------------------------------------------
    // MÉTODOS AUXILIARES (privados)
    // ------------------------------------------------------------------

    /**
     * Deja el correo recibido sin espacios y en minúsculas.
     * Se llama ANTES de validar, para guardar y comparar siempre igual.
     */
    private function normalizeEmail(Request $request): void
    {
        $request->merge([
            'email' => Str::lower(trim((string) $request->input('email'))),
        ]);
    }

    /**
     * Convierte la lista de ids recibida en una colección de textos sin repetidos.
     *
     * @param  array<int, mixed> $profileIds
     */
    private function uniqueProfileIds(array $profileIds): Collection
    {
        return collect($profileIds)
            ->map(fn ($id) => (string) $id)
            ->unique()
            ->values();
    }

    /**
     * Comprueba que todos los perfiles recibidos existan en la base de datos.
     */
    private function allProfilesExist(Collection $profileIds): bool
    {
        $existing = AccessProfile::query()
            ->whereIn('_id', $profileIds->all())
            ->count();

        return $existing === $profileIds->count();
    }

    /**
     * Calcula el siguiente código de usuario: USR-000001, USR-000002...
     */
    private function nextUserCode(): string
    {
        $lastUser = User::query()->orderBy('created_at', 'desc')->first();

        $nextNumber = 1;

        if ($lastUser && ! empty($lastUser->code)) {
            $nextNumber = (int) str_replace('USR-', '', $lastUser->code) + 1;
        }

        return 'USR-' . str_pad((string) $nextNumber, 6, '0', STR_PAD_LEFT);
    }

    /**
     * Respuesta 422 cuando algún perfil enviado no existe.
     */
    private function missingProfilesResponse(): JsonResponse
    {
        return response()->json([
            'message' => 'Uno o más perfiles de autorización no existen.',
        ], 422);
    }

    /**
     * Respuesta 422 cuando el correo ya está registrado.
     */
    private function duplicateEmailResponse(): JsonResponse
    {
        return response()->json([
            'message' => 'El correo electrónico ya está registrado.',
            'errors'  => [
                'email' => ['El correo electrónico ya está registrado.'],
            ],
        ], 422);
    }

    /**
     * Devuelve los perfiles de autorización del usuario (id, código, nombre
     * y descripción) para mostrarlos en la tabla y en el detalle.
     *
     * @return array<int, array<string, mixed>>
     */
    private function getUserProfiles(User $user): array
    {
        return $user
            ->userProfiles()
            ->with('accessProfile')
            ->get()
            ->map(function ($userProfile) {
                $profile = $userProfile->accessProfile;

                // Si el perfil ya no existe, se omite.
                if (! $profile) {
                    return null;
                }

                return [
                    'id'          => (string) $profile->getKey(),
                    'code'        => $profile->code,
                    'name'        => $profile->name,
                    'description' => $profile->description,
                ];
            })
            ->filter()
            ->values()
            ->all();
    }

    /**
     * Reemplaza las asignaciones de perfil del usuario por las recibidas:
     * borra las anteriores y crea una por cada perfil indicado.
     *
     * @param array<int, string> $profileIds
     */
    private function syncUserProfiles(User $user, array $profileIds): void
    {
        $user->userProfiles()->delete();

        foreach ($profileIds as $profileId) {
            UserProfile::create([
                'user_id'    => $user->getKey(),
                'profile_id' => (string) $profileId,
            ]);
        }
    }
}
