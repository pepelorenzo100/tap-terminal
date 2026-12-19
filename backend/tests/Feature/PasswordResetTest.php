<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Mail\PasswordResetMail;
use App\Models\PasswordResetToken;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

/**
 * ============================================================================
 * PRUEBAS DE RECUPERACIÓN DE CONTRASEÑA
 * ============================================================================
 *
 * Archivo: backend/tests/Feature/PasswordResetTest.php
 *
 * ¿Qué es un "Feature test"?
 *   Es una prueba de integración: simula una petición HTTP real a la API
 *   (por ejemplo POST /api/forgot-password) y comprueba la respuesta y lo
 *   que quedó guardado en MongoDB.
 *
 * ¿Qué flujo prueba?
 *   1. El usuario pide recuperar su contraseña  -> POST /api/forgot-password
 *      El sistema genera un token y lo manda por correo.
 *   2. El usuario abre el enlace del correo y escribe una contraseña nueva
 *      -> POST /api/reset-password
 *
 * ¿Qué reglas de seguridad se comprueban?
 *   - Nunca se revela si un correo existe o no (misma respuesta siempre).
 *   - El token se guarda "hasheado" (cifrado en un solo sentido), nunca tal cual.
 *   - El token caduca a los 60 minutos.
 *   - El token solo se puede usar una vez.
 *   - Al cambiar la contraseña se cierran todas las sesiones anteriores.
 *
 * Cómo ejecutarlo (desde la carpeta backend):
 *   php artisan test --filter=PasswordResetTest
 *
 * Cada prueba sigue el patrón "Preparar -> Ejecutar -> Verificar":
 *   Preparar:  crear los datos necesarios.
 *   Ejecutar:  hacer la petición a la API.
 *   Verificar: comprobar con "assert..." que el resultado es el esperado.
 */
class PasswordResetTest extends TestCase
{
    /**
     * Token "en claro" que el usuario recibiría por correo.
     * En la base de datos solo se guarda su versión hasheada (sha256).
     */
    private const PLAIN_TOKEN = 'token-de-prueba-123';

    /**
     * setUp() se ejecuta ANTES de cada prueba.
     * Aquí dejamos limpias las colecciones que usaremos para que una prueba
     * no dependa de los datos que dejó la anterior.
     */
    protected function setUp(): void
    {
        parent::setUp();

        User::query()->delete();
        PasswordResetToken::query()->delete();
    }

    // ------------------------------------------------------------------
    // MÉTODOS AUXILIARES (no son pruebas, solo evitan repetir código)
    // ------------------------------------------------------------------

    /**
     * Crea un usuario de prueba con la contraseña "PasswordViejo123!".
     */
    private function createUser(string $email = 'reset@example.com'): User
    {
        return User::create([
            'code'     => 'USR-' . fake()->unique()->numerify('######'),
            'name'     => 'Usuario Reset Test',
            'email'    => $email,
            'phone'    => '+523141234567',
            'password' => Hash::make('PasswordViejo123!'),
        ]);
    }

    /**
     * Guarda en la base un token de recuperación igual al que crearía el
     * sistema: guardamos el HASH sha256 del token, no el token en claro.
     *
     * @param string      $email     Correo al que pertenece el token.
     * @param mixed|null  $createdAt Fecha de creación (por defecto: ahora).
     */
    private function createResetToken(string $email, $createdAt = null): void
    {
        PasswordResetToken::create([
            'email'      => $email,
            'token'      => hash('sha256', self::PLAIN_TOKEN),
            'created_at' => $createdAt ?? now(),
        ]);
    }

    /**
     * Datos válidos para POST /api/reset-password.
     * Cada prueba puede cambiar solo lo que necesite con $override.
     *
     * @param array<string, string> $override Campos a sustituir.
     * @return array<string, string>
     */
    private function resetPayload(array $override = []): array
    {
        return array_merge([
            'email'                 => 'reset@example.com',
            'token'                 => self::PLAIN_TOKEN,
            'password'              => 'PasswordNuevo123!',
            'password_confirmation' => 'PasswordNuevo123!',
        ], $override);
    }

    // ------------------------------------------------------------------
    // PRUEBAS DE POST /api/forgot-password
    // ------------------------------------------------------------------

    /**
     * Si el correo existe: se manda un correo y se guarda el token hasheado.
     */
    public function test_forgot_password_sends_mail_and_stores_hashed_token(): void
    {
        // Preparar: Mail::fake() evita enviar correos reales y nos deja
        // comprobar después si el sistema "intentó" enviarlos.
        Mail::fake();
        $this->createUser();

        // Ejecutar: pedimos la recuperación.
        $response = $this->postJson('/api/forgot-password', [
            'email' => 'reset@example.com',
        ]);

        // Verificar: respuesta correcta (200).
        $response->assertOk();

        // Verificar: se envió exactamente 1 correo.
        // (Si PasswordResetMail implementa ShouldQueue, usa assertQueued.)
        Mail::assertSent(PasswordResetMail::class, 1);

        // Verificar: quedó 1 token guardado, con formato sha256 (64 caracteres).
        $stored = PasswordResetToken::where('email', 'reset@example.com')->first();
        $this->assertNotNull($stored);
        $this->assertSame(64, strlen((string) $stored->token));
    }

    /**
     * Si el correo NO existe: la respuesta es idéntica y no se envía nada.
     * Así un atacante no puede averiguar qué correos están registrados.
     */
    public function test_forgot_password_does_not_reveal_unknown_email(): void
    {
        Mail::fake();
        $this->createUser();

        // Ejecutar: una petición con correo real y otra con correo inventado.
        $known   = $this->postJson('/api/forgot-password', ['email' => 'reset@example.com']);
        $unknown = $this->postJson('/api/forgot-password', ['email' => 'noexiste@example.com']);

        // Verificar: ambas responden 200 con el MISMO mensaje.
        $unknown->assertOk();
        $this->assertSame($known->json('message'), $unknown->json('message'));

        // Verificar: solo se envió el correo del usuario real y no se creó
        // ningún token para el correo inventado.
        Mail::assertSent(PasswordResetMail::class, 1);
        $this->assertSame(
            0,
            PasswordResetToken::where('email', 'noexiste@example.com')->count()
        );
    }

    /**
     * Un correo con formato inválido se rechaza con error 422 (validación).
     */
    public function test_forgot_password_requires_a_valid_email(): void
    {
        $this->postJson('/api/forgot-password', ['email' => 'no-es-correo'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['email']);
    }

    // ------------------------------------------------------------------
    // PRUEBAS DE POST /api/reset-password
    // ------------------------------------------------------------------

    /**
     * Caso feliz: con token válido la contraseña cambia, el token se borra
     * y las sesiones anteriores se cierran.
     */
    public function test_reset_password_changes_password_and_revokes_sessions(): void
    {
        // Preparar: usuario con una sesión abierta y un token de recuperación.
        $user = $this->createUser();
        $user->createToken('sesion-anterior');
        $this->createResetToken($user->email);

        // Ejecutar: restablecemos la contraseña.
        $this->postJson('/api/reset-password', $this->resetPayload())->assertOk();

        // Verificar: la contraseña nueva funciona y la vieja ya no.
        $user->refresh();
        $this->assertTrue(Hash::check('PasswordNuevo123!', $user->password));
        $this->assertFalse(Hash::check('PasswordViejo123!', $user->password));

        // Verificar: ya no queda ninguna sesión activa del usuario.
        $this->assertSame(0, $user->tokens()->count(), 'Debe revocar las sesiones activas.');

        // Verificar: el token de recuperación se eliminó (un solo uso).
        $this->assertSame(0, PasswordResetToken::where('email', $user->email)->count());
    }

    /**
     * El mismo enlace no se puede usar dos veces.
     */
    public function test_reset_password_token_cannot_be_reused(): void
    {
        $user = $this->createUser();
        $this->createResetToken($user->email);

        // Primer uso: correcto.
        $this->postJson('/api/reset-password', $this->resetPayload())->assertOk();

        // Segundo uso con el mismo token: debe rechazarse (422).
        $this->postJson('/api/reset-password', $this->resetPayload([
            'password'              => 'OtroPassword123!',
            'password_confirmation' => 'OtroPassword123!',
        ]))->assertStatus(422);
    }

    /**
     * Un token equivocado se rechaza y la contraseña no cambia.
     */
    public function test_reset_password_rejects_wrong_token(): void
    {
        $user = $this->createUser();
        $this->createResetToken($user->email);

        $this->postJson('/api/reset-password', $this->resetPayload([
            'token' => 'token-incorrecto',
        ]))->assertStatus(422);

        // La contraseña original sigue siendo la misma.
        $user->refresh();
        $this->assertTrue(Hash::check('PasswordViejo123!', $user->password));
    }

    /**
     * Un token con más de 60 minutos de antigüedad está caducado.
     */
    public function test_reset_password_rejects_expired_token(): void
    {
        $user = $this->createUser();

        // Token creado hace 61 minutos (el límite es 60).
        $this->createResetToken($user->email, now()->subMinutes(61));

        $this->postJson('/api/reset-password', $this->resetPayload())
            ->assertStatus(422);

        // El sistema además borra el token caducado.
        $this->assertSame(0, PasswordResetToken::where('email', $user->email)->count());
    }

    /**
     * La contraseña nueva debe tener mínimo 8 caracteres y coincidir con su
     * confirmación.
     */
    public function test_reset_password_validates_confirmation_and_length(): void
    {
        $user = $this->createUser();
        $this->createResetToken($user->email);

        // Demasiado corta (menos de 8 caracteres).
        $this->postJson('/api/reset-password', $this->resetPayload([
            'password'              => 'corta',
            'password_confirmation' => 'corta',
        ]))->assertStatus(422)->assertJsonValidationErrors(['password']);

        // La confirmación no coincide con la contraseña.
        $this->postJson('/api/reset-password', $this->resetPayload([
            'password_confirmation' => 'NoCoincide123!',
        ]))->assertStatus(422)->assertJsonValidationErrors(['password']);
    }
}
