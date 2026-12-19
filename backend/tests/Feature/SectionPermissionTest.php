<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\AccessProfile;
use App\Models\Section;
use App\Models\User;
use App\Models\UserProfile;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * ============================================================================
 * PRUEBAS DE CONTROL DE ACCESO POR SECCIÓN
 * ============================================================================
 *
 * Archivo: backend/tests/Feature/SectionPermissionTest.php
 *
 * ¿Qué se prueba?
 *   El middleware CheckSectionPermission, que se usa en las rutas como
 *   "section:SEC-PRODUCTS". Su trabajo es decidir si un usuario puede entrar
 *   a una sección según sus perfiles de autorización:
 *
 *       Usuario -> UserProfile -> AccessProfile -> section_ids -> Section
 *
 * ¿Cómo se prueba?
 *   Con peticiones HTTP reales a rutas protegidas:
 *       /api/products         exige la sección SEC-PRODUCTS
 *       /api/users            exige la sección SEC-USERS
 *       /api/access-profiles  exige la sección SEC-PROFILES
 *
 * Respuestas esperadas:
 *       200 -> tiene permiso
 *       401 -> no ha iniciado sesión
 *       403 -> inició sesión pero NO tiene permiso
 *
 * Seguridad de los datos:
 *   Estas pruebas solo borran lo que ellas mismas crean (se anotan en
 *   $created y se eliminan en tearDown). Así no se pierden datos reales si la
 *   base de pruebas se comparte con desarrollo.
 *
 * Cómo ejecutarlo (desde la carpeta backend):
 *   php artisan test --filter=SectionPermissionTest
 */
class SectionPermissionTest extends TestCase
{
    /**
     * Lista de registros creados por la prueba en curso.
     * Se usa para borrarlos al terminar.
     *
     * @var array<int, Model>
     */
    private array $created = [];

    /**
     * tearDown() se ejecuta DESPUÉS de cada prueba: limpia lo que se creó.
     * Se borra en orden inverso (lo último que se creó, primero).
     */
    protected function tearDown(): void
    {
        foreach (array_reverse($this->created) as $model) {
            $model->delete();
        }

        parent::tearDown();
    }

    // ------------------------------------------------------------------
    // MÉTODOS AUXILIARES (no son pruebas, solo preparan datos)
    // ------------------------------------------------------------------

    /**
     * Anota un modelo para borrarlo al final y lo devuelve.
     *
     * @template T of Model
     * @param  T $model
     * @return T
     */
    private function track(Model $model): Model
    {
        $this->created[] = $model;

        return $model;
    }

    /**
     * Devuelve la sección con ese código (por ejemplo "SEC-PRODUCTS").
     * Si no existe en la base, la crea solo para esta prueba.
     */
    private function section(string $code): Section
    {
        $existing = Section::query()->where('code', $code)->first();

        if ($existing) {
            return $existing;
        }

        return $this->track(Section::forceCreate([
            'code'        => $code,
            'name'        => $code,
            'description' => 'Sección de prueba',
            'route'       => '/' . strtolower($code),
        ]));
    }

    /**
     * Crea un usuario con tantos perfiles de autorización como se pidan.
     *
     * Ejemplo: userWithProfiles([['SEC-PRODUCTS'], ['SEC-USERS']])
     *   -> usuario con 2 perfiles: el primero da acceso a productos y el
     *      segundo a usuarios.
     *
     * @param  array<int, array<int, string>> $perfiles Lista de perfiles; cada
     *                                                  uno es una lista de
     *                                                  códigos de sección.
     */
    private function userWithProfiles(array $perfiles): User
    {
        // 1) Crear el usuario (con correo único para no chocar con otros).
        $user = $this->track(User::create([
            'code'     => 'USR-' . fake()->unique()->numerify('######'),
            'name'     => 'Usuario Permisos',
            'email'    => 'test-' . Str::random(8) . '@example.com',
            'phone'    => '+523141234567',
            'password' => Hash::make('Password123!'),
        ]));

        foreach ($perfiles as $codes) {
            // 2) Convertir los códigos de sección en sus identificadores.
            $ids = array_map(
                fn (string $code) => (string) $this->section($code)->getKey(),
                $codes
            );

            // 3) Crear el perfil de autorización con esas secciones.
            $profile = $this->track(AccessProfile::forceCreate([
                'code'        => 'TEST-' . Str::upper(Str::random(6)),
                'name'        => 'Perfil de prueba',
                'description' => 'Perfil de prueba',
                'section_ids' => $ids,
            ]));

            // 4) Asignar el perfil al usuario.
            $this->track(UserProfile::forceCreate([
                'user_id'    => $user->getKey(),
                'profile_id' => (string) $profile->getKey(),
            ]));
        }

        return $user;
    }

    /**
     * Genera un token de sesión (Sanctum) para el usuario.
     * Se envía en cada petición como "Authorization: Bearer <token>".
     */
    private function tokenFor(User $user): string
    {
        return $user->createToken('test')->plainTextToken;
    }

    // ------------------------------------------------------------------
    // PRUEBAS
    // ------------------------------------------------------------------

    /**
     * Sin token no hay acceso: 401 (no autenticado).
     */
    public function test_guest_gets_401(): void
    {
        $this->getJson('/api/products')->assertUnauthorized();
    }

    /**
     * Con sesión pero sin ningún perfil asignado: 403 (prohibido).
     */
    public function test_user_without_profiles_gets_403(): void
    {
        $user = $this->userWithProfiles([]); // [] = ningún perfil

        $this->withToken($this->tokenFor($user))
            ->getJson('/api/products')
            ->assertForbidden();
    }

    /**
     * Con un perfil que incluye la sección: 200 (acceso permitido).
     */
    public function test_user_with_the_section_can_access(): void
    {
        $user = $this->userWithProfiles([['SEC-PRODUCTS']]);

        $this->withToken($this->tokenFor($user))
            ->getJson('/api/products')
            ->assertOk();
    }

    /**
     * Solo se puede entrar a las secciones del perfil, a ninguna otra.
     */
    public function test_user_cannot_access_a_section_missing_from_their_profile(): void
    {
        // Perfil con SEC-USERS únicamente.
        $user  = $this->userWithProfiles([['SEC-USERS']]);
        $token = $this->tokenFor($user);

        $this->withToken($token)->getJson('/api/users')->assertOk();                // sí
        $this->withToken($token)->getJson('/api/products')->assertForbidden();      // no
        $this->withToken($token)->getJson('/api/access-profiles')->assertForbidden(); // no
    }

    /**
     * Si el usuario tiene varios perfiles, se suman sus secciones.
     */
    public function test_sections_of_multiple_profiles_are_combined(): void
    {
        // Perfil A: productos. Perfil B: usuarios.
        $user  = $this->userWithProfiles([['SEC-PRODUCTS'], ['SEC-USERS']]);
        $token = $this->tokenFor($user);

        $this->withToken($token)->getJson('/api/products')->assertOk();
        $this->withToken($token)->getJson('/api/users')->assertOk();
        $this->withToken($token)->getJson('/api/access-profiles')->assertForbidden();
    }

    /**
     * GET /api/me debe listar solo las secciones asignadas al usuario
     * (el frontend las usa para mostrar u ocultar el menú).
     */
    public function test_me_returns_only_the_assigned_sections(): void
    {
        $user = $this->userWithProfiles([['SEC-PRODUCTS']]);

        $codes = $this->withToken($this->tokenFor($user))
            ->getJson('/api/me')
            ->assertOk()
            ->json('data.sections.*.code');

        $this->assertSame(['SEC-PRODUCTS'], $codes);
    }
}
