<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\PasswordResetMail;
use App\Models\PasswordResetToken;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * ============================================================================
 * TAP TERMINAL - AUTHCONTROLLER (AUTENTICACIÓN)
 * ============================================================================
 *
 * Archivo: backend/app/Http/Controllers/Api/AuthController.php
 *
 * Responsabilidades:
 *   - Iniciar sesión (login).
 *   - Consultar el usuario autenticado y sus permisos (me).
 *   - Cerrar sesión (logout).
 *   - Solicitar la recuperación de contraseña (forgotPassword).
 *   - Restablecer la contraseña con un token (resetPassword).
 *
 * Cómo funciona la autenticación:
 *   Angular -> AuthController -> Laravel Sanctum -> User -> MongoDB
 *   Sanctum entrega un "token" al iniciar sesión; Angular lo manda en cada
 *   petición como "Authorization: Bearer <token>".
 *
 * Cómo funciona la recuperación de contraseña:
 *   1. POST /api/forgot-password: se crea un token, se guarda su HASH en
 *      MongoDB y se envía por correo un enlace con el token en claro.
 *   2. El usuario abre el enlace (pantalla /reset-password de Angular).
 *   3. POST /api/reset-password: se valida el token y se guarda la nueva
 *      contraseña (siempre cifrada con Hash::make).
 */
class AuthController extends Controller
{
    /**
     * Minutos que dura vigente un token de recuperación de contraseña.
     */
    private const RESET_TOKEN_MINUTES = 60;

    // ------------------------------------------------------------------
    // INICIAR SESIÓN
    // ------------------------------------------------------------------

    /**
     * Inicia sesión y devuelve un token de Sanctum.
     *
     * Ruta pública: POST /api/login
     * Recibe: email, password y (opcional) device_name.
     */
    public function login(Request $request): JsonResponse
    {
        // El correo se guarda siempre en minúsculas; aquí se hace lo mismo
        // para que "Pepe@x.com" y "pepe@x.com" sean el mismo usuario.
        $this->normalizeEmail($request);

        $validated = $request->validate([
            'email'       => ['required', 'email', 'max:255'],
            'password'    => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:100'],
        ]);

        $user = User::where('email', $validated['email'])->first();

        // Un solo mensaje para "usuario inexistente" y "contraseña incorrecta":
        // así no se revela qué correos están registrados.
        if (! $user || ! Hash::check($validated['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['Las credenciales proporcionadas no son válidas.'],
            ]);
        }

        $deviceName = $validated['device_name'] ?? 'TAP Terminal Web';

        // Token de Sanctum: es lo que Angular guardará para las siguientes peticiones.
        $token = $user->createToken($deviceName)->plainTextToken;

        return response()->json([
            'message' => 'Inicio de sesión correcto.',
            'data'    => [
                'user'       => $user,
                'token'      => $token,
                'token_type' => 'Bearer',
            ],
        ], 200);
    }

    // ------------------------------------------------------------------
    // RECUPERACIÓN DE CONTRASEÑA
    // ------------------------------------------------------------------

    /**
     * Solicita la recuperación de contraseña.
     *
     * Ruta pública: POST /api/forgot-password
     * Recibe: email.
     *
     * IMPORTANTE: la respuesta es siempre la misma, exista o no el correo.
     * Así nadie puede averiguar qué cuentas están registradas.
     */
    public function forgotPassword(Request $request): JsonResponse
    {
        $this->normalizeEmail($request);

        $validated = $request->validate([
            'email' => ['required', 'email', 'max:255'],
        ]);

        $email = $validated['email'];

        $user = User::where('email', $email)->first();

        // El correo no existe: respondemos igual, sin crear token ni enviar nada.
        if (! $user) {
            return $this->forgotPasswordResponse();
        }

        // Solo queda vigente la última solicitud de ese correo.
        PasswordResetToken::where('email', $email)->delete();

        // Token aleatorio y seguro. Este valor viaja por correo y NO se guarda
        // tal cual en la base de datos.
        $plainToken = Str::random(64);

        // En MongoDB se guarda únicamente el HASH (sha256) del token.
        // Si alguien lee la colección, no puede usar ese valor para entrar.
        PasswordResetToken::create([
            'email'      => $email,
            'token'      => hash('sha256', $plainToken),
            'created_at' => now(),
        ]);

        // Dirección de Angular. Sale de config/app.php (clave "frontend_url");
        // se usa config() y no env() porque env() no funciona con config:cache.
        $frontendUrl = rtrim(
            (string) config('app.frontend_url', 'http://localhost:4200'),
            '/'
        );

        // Ejemplo: http://localhost:4200/reset-password?token=...&email=...
        $resetUrl = $frontendUrl
            . '/reset-password?token=' . urlencode($plainToken)
            . '&email=' . urlencode($email);

        Mail::to($email)->send(
            new PasswordResetMail($email, $plainToken, $resetUrl)
        );

        return $this->forgotPasswordResponse();
    }

    /**
     * Restablece la contraseña usando el token recibido por correo.
     *
     * Ruta pública: POST /api/reset-password
     * Recibe: email, token, password y password_confirmation.
     *
     * El token debe existir, corresponder al correo, no haber expirado y
     * coincidir con el hash guardado. Solo se puede usar una vez.
     */
    public function resetPassword(Request $request): JsonResponse
    {
        $this->normalizeEmail($request);

        $validated = $request->validate([
            'email'    => ['required', 'email', 'max:255'],
            'token'    => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $email = $validated['email'];

        // 1) ¿Existe una solicitud de recuperación para este correo?
        $resetToken = PasswordResetToken::where('email', $email)->first();

        if (! $resetToken) {
            return $this->invalidResetLinkResponse();
        }

        // 2) ¿Sigue vigente? (60 minutos desde que se creó)
        $createdAt = $resetToken->created_at;

        if (
            ! $createdAt
            || $createdAt->lt(now()->subMinutes(self::RESET_TOKEN_MINUTES))
        ) {
            $resetToken->delete();

            return $this->invalidResetLinkResponse();
        }

        // 3) ¿El token recibido coincide con el hash guardado?
        // hash_equals compara en tiempo constante (evita ataques de tiempo).
        $tokenHash = hash('sha256', $validated['token']);

        if (! hash_equals((string) $resetToken->token, $tokenHash)) {
            return $this->invalidResetLinkResponse();
        }

        // 4) ¿Existe el usuario?
        $user = User::where('email', $email)->first();

        if (! $user) {
            return $this->invalidResetLinkResponse();
        }

        // 5) Guardar la nueva contraseña (siempre cifrada).
        $user->password = Hash::make($validated['password']);
        $user->save();

        // 6) El token solo puede usarse una vez.
        $resetToken->delete();

        // 7) Cerrar las sesiones abiertas: el usuario debe entrar de nuevo
        // con su nueva contraseña.
        $user->tokens()->delete();

        return response()->json([
            'message' => 'La contraseña fue restablecida correctamente.',
        ], 200);
    }

    // ------------------------------------------------------------------
    // USUARIO AUTENTICADO Y CIERRE DE SESIÓN
    // ------------------------------------------------------------------

    /**
     * Devuelve el usuario autenticado, sus perfiles y las secciones permitidas.
     * Angular usa las secciones para mostrar u ocultar el menú.
     *
     * Ruta protegida: GET /api/me (Authorization: Bearer <token>)
     */
    public function me(Request $request): JsonResponse
    {
        $user = $request->user();

        // Usuario -> asignaciones (UserProfile) -> perfiles (AccessProfile)
        $accessProfiles = $user
            ->userProfiles()
            ->get()
            ->map(fn ($userProfile) => $userProfile->accessProfile)
            ->filter()
            ->values();

        // Perfiles -> secciones (sin repetir las que aparecen en varios perfiles)
        $sections = $accessProfiles
            ->flatMap(fn ($accessProfile) => $accessProfile->sections())
            ->unique(fn ($section) => (string) $section->getKey())
            ->values();

        return response()->json([
            'message' => 'Usuario autenticado correctamente.',
            'data'    => [
                'user'            => $user,
                'access_profiles' => $accessProfiles
                    ->map(fn ($profile) => [
                        'id'          => (string) $profile->getKey(),
                        'code'        => $profile->code,
                        'name'        => $profile->name,
                        'description' => $profile->description,
                    ])
                    ->values(),
                'sections'        => $sections
                    ->map(fn ($section) => [
                        'id'          => (string) $section->getKey(),
                        'code'        => $section->code,
                        'name'        => $section->name,
                        'description' => $section->description,
                        'route'       => $section->route,
                    ])
                    ->values(),
            ],
        ], 200);
    }

    /**
     * Cierra la sesión: revoca únicamente el token usado en esta petición.
     *
     * Ruta protegida: POST /api/logout
     */
    public function logout(Request $request): JsonResponse
    {
        $token = $request->user()->currentAccessToken();

        if ($token) {
            $token->delete();
        }

        // Olvida al usuario en el guard para que la misma petición ya no lo vea.
        Auth::guard('sanctum')->forgetUser();

        return response()->json([
            'message' => 'Sesión cerrada correctamente.',
        ], 200);
    }

    // ------------------------------------------------------------------
    // MÉTODOS AUXILIARES (privados)
    // ------------------------------------------------------------------

    /**
     * Deja el correo recibido sin espacios y en minúsculas.
     * Se llama ANTES de validar, para trabajar siempre con el mismo formato.
     */
    private function normalizeEmail(Request $request): void
    {
        $request->merge([
            'email' => Str::lower(trim((string) $request->input('email'))),
        ]);
    }

    /**
     * Respuesta única de "olvidé mi contraseña" (no revela si el correo existe).
     */
    private function forgotPasswordResponse(): JsonResponse
    {
        return response()->json([
            'message' => 'Si el correo está registrado, recibirás instrucciones '
                . 'para recuperar tu contraseña.',
        ], 200);
    }

    /**
     * Respuesta única cuando el enlace de recuperación no sirve
     * (no existe, expiró, el token no coincide o el usuario no existe).
     */
    private function invalidResetLinkResponse(): JsonResponse
    {
        return response()->json([
            'message' => 'El enlace de recuperación no es válido o ha expirado.',
        ], 422);
    }
}
