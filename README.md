# TAP Terminal

## Sistema de Administración — Productos, Usuarios, Perfiles y Autenticación

Aplicación web para la administración de productos, usuarios y perfiles de acceso, con arquitectura separada de frontend y backend.

Implementa CRUD completos con Angular, Laravel, PHP y MongoDB, además de autenticación con recuperación de contraseña, control de accesos por perfil y bitácora de cambios.

---

# 1. Información del proyecto

| | |
|---|---|
| **Proyecto** | TAP Terminal |
| **Módulos** | Productos, Usuarios, Perfiles, Autenticación, Control de accesos, Bitácora |
| **Autor** | Ing. Jose Manuel Lorenzo Martinez |
| **Presentación** | Examen de admisión — Área de Desarrollo, Grupo TAP Terminal |

---

# 2. Descripción

El sistema permite:

- Gestionar **productos** (CRUD, exportación a Excel y PDF).
- Gestionar **usuarios** (CRUD, detalle con perfiles relacionados, foto de perfil, exportación a Excel y PDF).
- Gestionar **perfiles de autorización** (CRUD, detalle en modal con secciones relacionadas, exportación a Excel y PDF).
- **Autenticar** usuarios (login, logout y recuperación de contraseña).
- **Restringir el acceso** de cada usuario a las secciones de sus perfiles.
- Registrar en **bitácora** el valor anterior y el actual de cada cambio.

Tecnologías principales:

- **Frontend:** Angular 19 + TypeScript 5.
- **Backend:** Laravel 11 + PHP 8.2.
- **Base de datos:** MongoDB (NoSQL).

---

# 3. Arquitectura

```
┌──────────────────────────────┐
│       ANGULAR (frontend)     │
│  pages / guards / services   │
└──────────────┬───────────────┘
               │ HTTP + JSON  (Authorization: Bearer <token>)
               ▼
┌──────────────────────────────┐
│        LARAVEL (API REST)    │
│  routes/api.php              │
│  middleware: auth:sanctum    │
│              section:SEC-XXX │
└──────────────┬───────────────┘
               ▼
┌──────────────────────────────┐
│          CONTROLADORES       │
│ Auth, Product, User,         │
│ AccessProfile, Section,      │
│ Profile, AuditLog            │
└──────────────┬───────────────┘
               ▼
┌──────────────────────────────┐
│     MODELOS (+ trait         │
│     Auditable = bitácora)    │
└──────────────┬───────────────┘
               ▼
┌──────────────────────────────┐
│           MONGODB            │
└──────────────────────────────┘
```

Colecciones de MongoDB:

| Colección | Contenido |
|---|---|
| `products` | Productos |
| `users` | Usuarios (contraseña cifrada) |
| `access_profiles` | Perfiles de autorización |
| `sections` | Secciones del sistema (SEC-DASHBOARD, SEC-PRODUCTS, SEC-USERS, SEC-PROFILES) |
| `user_profiles` | Relación usuario ↔ perfil de autorización |
| `profiles` | Información personal del usuario autenticado |
| `audit_logs` | Bitácora de cambios |
| `password_reset_tokens` | Tokens de recuperación (solo el hash) |
| `personal_access_tokens` | Sesiones (Laravel Sanctum) |

---

# 4. Tecnologías utilizadas

## Frontend
- Angular 19, TypeScript, HTML y CSS
- Angular Forms, HttpClient, Router, Guards e Interceptor
- SheetJS (`xlsx`) para Excel y jsPDF + jspdf-autotable para PDF
- Jasmine y Karma para pruebas

## Backend
- PHP 8.2 y Laravel 11
- Laravel Sanctum (tokens de sesión)
- Paquete oficial `mongodb/laravel-mongodb`
- PHPUnit para pruebas

## Herramientas
- Visual Studio Code, PowerShell, Google Chrome, npm, Composer
- MongoDB Compass
- Postman (documentación de la API)
- GitHub Actions (integración continua)

---

# 5. Funcionalidades

## Productos
- Alta, consulta, visualización, edición y eliminación (con confirmación).
- Código generado automáticamente (`PROD-` + ULID).
- Nombre, marca y precio requeridos (precio de máximo 3 dígitos).
- Fecha de creación automática, mostrada como `DD/MM/YYYY HH:MM`.
- Exportación a Excel y PDF.

## Usuarios
- Alta, consulta, edición, eliminación y detalle.
- Código generado automáticamente (`USR-000001`, `USR-000002`, …).
- Usuario = correo electrónico único (se guarda siempre en minúsculas).
- Foto de perfil requerida al crear (JPG, PNG o WEBP, máximo 2 MB).
- Teléfono opcional con código de país (ejemplo `+523141234567`).
- Contraseña de mínimo 8 caracteres, cifrada con bcrypt.
- Al menos un perfil de autorización por usuario.
- Detalle: usuario, nombre, teléfono, foto y lista de perfiles.
- Exportación a Excel y PDF.

## Perfiles de autorización
- Alta, consulta, edición y eliminación.
- Código generado automáticamente (`PRF-000001`, …).
- Detalle en modal: código, nombre, descripción, fechas y secciones permitidas.
- Exportación a Excel y PDF.

## Autenticación
- Login y logout con tokens de Laravel Sanctum.
- Recuperación de contraseña (ver sección 9).

## Control de accesos
- Cada usuario solo entra a las secciones incluidas en sus perfiles.
- Dos capas: Angular oculta y redirige; Laravel responde **403** aunque se llame a la API directamente.
- El Dashboard muestra únicamente las tarjetas de las secciones permitidas.

## Bitácora
- Cada alta, edición o eliminación guarda el valor anterior y el actual.
- Los campos ocultos del modelo (por ejemplo `password`) nunca se guardan en la bitácora.

---

# 6. Formato de fechas

Todas las fechas se muestran como **`DD/MM/YYYY HH:MM`** (por ejemplo `19/12/2026 08:36`) en tablas, detalles, Excel y PDF.

---

# 7. Autenticación

## 7.1 Login y logout

- `POST /api/login` valida el correo (en minúsculas) y la contraseña contra el hash guardado.
- Devuelve un token Bearer que Angular envía en cada petición mediante `AuthInterceptor`.
- `POST /api/logout` revoca únicamente el token de la sesión actual.
- Si Laravel responde 401, el interceptor limpia la sesión y regresa al login.

## 7.2 Recuperación de contraseña

1. El usuario escribe su correo en "¿Olvidaste tu contraseña?".
2. El backend valida que exista en la base de datos.
3. Si existe, genera un token aleatorio, **guarda solo su hash (sha256)** y envía por correo un enlace con el token.
4. La respuesta es siempre la misma, exista o no el correo (no revela qué cuentas están registradas).
5. El enlace abre la pantalla de nueva contraseña. El token:
   - dura **60 minutos**,
   - se puede usar **una sola vez**,
   - al usarse, **cierra las sesiones abiertas** del usuario.

> **Decisión de diseño:** no se envía la contraseña en texto plano. Las contraseñas se guardan con hash de un solo sentido, por lo que no pueden recuperarse; el sistema entrega un enlace seguro para definir una nueva.

En desarrollo (`MAIL_MAILER=log`) el correo no se envía: queda escrito en `backend/storage/logs/laravel.log` (ver sección 17).

---

# 8. Control de accesos

Cada usuario tiene uno o varios perfiles de autorización (`AccessProfile`) y cada perfil incluye una lista de secciones (`Section`).

Middleware `CheckSectionPermission`, usado en rutas como `section:SEC-PRODUCTS`:

```
Petición → ¿usuario autenticado?                       (401 si no)
         → ¿tiene perfiles asignados?                  (403 si no)
         → ¿la sección existe?                         (403 si no)
         → ¿alguno de sus perfiles incluye la sección? (403 si no)
         → autorizado: continúa al controlador
```

- **Backend:** `backend/app/Http/Middleware/CheckSectionPermission.php`, aplicado por grupos de rutas en `backend/routes/api.php`.
- **Frontend:** `auth.guard.ts` y `section.guard.ts` restringen la navegación; el menú y el Dashboard solo muestran lo permitido.

> **Nota:** `Profile` y `AccessProfile` son conceptos distintos. `Profile` es la información personal del usuario autenticado. `AccessProfile` agrupa secciones y es lo que el examen llama "Perfiles de usuarios".

---

# 9. Seguridad

- Contraseñas cifradas con bcrypt; el hash nunca se devuelve en la API.
- Validaciones en frontend (experiencia de usuario) y en backend (autoridad final).
- Token de recuperación guardado solo como hash, de un solo uso y con vencimiento.
- Respuestas que no revelan si un correo está registrado (login y recuperación).
- Correo normalizado (minúsculas y sin espacios) en alta, edición, login y recuperación.
- Rutas protegidas con `auth:sanctum` y con el middleware de sección.
- La bitácora excluye los campos ocultos (contraseñas).
- Credenciales y claves solo en `backend/.env`, fuera del control de versiones.

---

# 10. Bitácora

Cada operación de creación, edición o eliminación sobre los modelos con el trait `Auditable` genera un registro en `audit_logs`:

```
entity        colección afectada (products, users, ...)
entity_id     identificador del registro
action        create | update | delete
old_values    cómo estaba ANTES
new_values    cómo quedó DESPUÉS
performed_by  usuario que hizo el cambio
fecha         created_at
```

En una edición, `old_values` y `new_values` contienen solo los campos que cambiaron, para compararlos campo por campo.

Consulta: `GET /api/audit-logs` (filtros opcionales `entity`, `from` y `to`).

---

# 11. API REST

Todas las rutas, salvo las públicas, requieren `Authorization: Bearer {token}`.

## 11.1 Públicas
```
POST   /api/login
POST   /api/forgot-password
POST   /api/reset-password
```

## 11.2 Sesión (solo autenticación)
```
GET    /api/me        usuario + perfiles + secciones permitidas
POST   /api/logout
```

## 11.3 Productos — sección SEC-PRODUCTS
```
GET    /api/products
POST   /api/products
GET    /api/products/{product}
PUT    /api/products/{product}
DELETE /api/products/{product}
```

## 11.4 Usuarios — sección SEC-USERS
```
GET    /api/users
POST   /api/users         (multipart: name, email, phone, password, profile_photo, profile_ids[])
GET    /api/users/{user}
PUT    /api/users/{user}
DELETE /api/users/{user}
```

## 11.5 Perfiles de autorización — sección SEC-PROFILES
```
GET    /api/access-profiles
POST   /api/access-profiles   (name, description, section_ids[])
GET    /api/access-profiles/{access_profile}
PUT    /api/access-profiles/{access_profile}
DELETE /api/access-profiles/{access_profile}
```

## 11.6 Secciones — sección SEC-PROFILES
```
GET    /api/sections
POST   /api/sections
GET    /api/sections/{section}
PUT    /api/sections/{section}
DELETE /api/sections/{section}
```

## 11.7 Perfil personal — solo autenticación
```
GET    /api/profile
PUT    /api/profile
DELETE /api/profile
```

## 11.8 Bitácora — solo lectura
```
GET    /api/audit-logs
GET    /api/audit-logs?entity=products
GET    /api/audit-logs?entity=users&from=2026-08-01&to=2026-08-25
```

---

# 12. Documentación de la API (Postman)

La carpeta `postman/` contiene la colección con ejemplos de petición y respuesta, organizada en: Autenticación, Bitácora, Perfil personal, Perfiles de autorización, Productos, Secciones y Usuarios. Incluye casos de error (422 por datos inválidos y por correo duplicado).

---

Archivo para importar en Postman: `postman/collections/TAP-Terminal-API.postman_collection.json`

# 13. Pruebas automatizadas

## Backend (PHPUnit) — 38 pruebas
```
cd backend
php artisan test
```
Cubren: login y logout, productos, usuarios (alta, correo duplicado, contraseña cifrada y oculta), bitácora, **recuperación de contraseña** (token con hash, de un solo uso, vencimiento, cierre de sesiones, respuesta que no revela el correo) y **permisos por sección** (401, 403, perfiles combinados).

Las pruebas usan una base de datos propia, **`tap_terminal_test`** (configurada en `backend/phpunit.xml`), para no modificar los datos reales de `tap_terminal`.

## Frontend (Jasmine / Karma) — 49 pruebas
```
cd frontend
npm test -- --watch=false --browsers=ChromeHeadless
```
Cubren: servicios (con `HttpClientTesting`, sin servidor real), componentes, navbar, Dashboard filtrado por permisos y el guard de secciones.

## Integración continua
GitHub Actions (`.github/workflows/`) ejecuta las pruebas de backend y de frontend en cada push.

---

# 14. Complejidad de los algoritmos

`n` = registros de la colección, `P` = perfiles de un usuario, `S` = secciones, `c` = campos de un registro.

| Operación | Costo |
|---|---|
| Login | Búsqueda por correo O(log n) con índice (O(n) sin él) + bcrypt, de costo constante a propósito |
| Middleware de sección | 3–4 consultas por petición; comparación en memoria O(P·S) |
| `GET /api/me` | 1 + 2P consultas, O(P) |
| `GET /api/users` | 2n + 1 consultas (patrón N+1). Con paginación y carga anticipada bajaría a 3 consultas |
| Alta de usuario | Correo único O(log n) con índice; código O(log n) con índice en `created_at`; asignar perfiles O(P) |
| Código de producto | O(1): ULID, sin consultar la base |
| Bitácora | O(c) por escritura (comparar campos) |
| Recuperación de contraseña | O(log n) para buscar el correo; hash sha256 de costo constante |
| Exportar a Excel o PDF | O(n·c) en tiempo y memoria, en el navegador |

---

# 15. Limitaciones conocidas y mejoras futuras

- **Permisos por sección, no por acción.** Quien tiene una sección puede ver, editar y eliminar en ella. Mejora: permisos de ver, editar y eliminar por separado.
- **Listados sin paginación** y con consultas N+1 en usuarios.
- **Código de usuario secuencial** calculado leyendo el último registro. Con altas simultáneas convendría un contador atómico en MongoDB.
- **Sin límite de intentos** en login ni en recuperación de contraseña (`throttle`).
- **Bitácora con cast `array`**, que guarda los valores como texto JSON. Mejora: guardarlos como documentos nativos de MongoDB.
- **Índices:** crear un índice único sobre `users.email`.
- **Asignar perfiles** requiere poder leer la lista de perfiles (sección SEC-PROFILES).
- Validaciones de los controladores a Form Requests y paginación en el frontend.

---

# 16. Estructura del proyecto

```
tap-terminal/
├── backend/
│   ├── app/
│   │   ├── Http/Controllers/Api/   Auth, Product, User, AccessProfile,
│   │   │                           Section, Profile, AuditLog, Health
│   │   ├── Http/Middleware/        CheckSectionPermission
│   │   ├── Mail/                   PasswordResetMail
│   │   ├── Models/                 Product, User, AccessProfile, Section,
│   │   │                           UserProfile, Profile, AuditLog,
│   │   │                           PasswordResetToken, PersonalAccessToken
│   │   └── Traits/                 Auditable (bitácora)
│   ├── config/
│   ├── database/seeders/           AuthorizationSeeder
│   ├── routes/api.php
│   ├── tests/                      Feature y Unit
│   └── phpunit.xml
│
├── frontend/
│   └── src/
│       ├── environments/           direcciones del backend
│       └── app/
│           ├── guards/             auth.guard, section.guard
│           ├── models/
│           ├── services/           auth, user, product, profile, section,
│           │                       access-profile, auth.interceptor
│           ├── shared/navbar/
│           └── pages/              dashboard, login, forgot-password,
│                                   reset-password, products, users,
│                                   profiles, profile
│
├── postman/
├── .github/workflows/
└── README.md
```

---

# 17. Ejecución del proyecto

## Requisitos
PHP 8.2, Composer, Node.js y npm, MongoDB en ejecución (`mongodb://127.0.0.1:27017`) y la extensión `mongodb` de PHP.

## Backend
```
cd backend
composer install
copy .env.example .env
php artisan key:generate
php artisan storage:link
php artisan serve --host=127.0.0.1 --port=8000
```
API: `http://127.0.0.1:8000/api`

Variables principales de `backend/.env`:
```
DB_CONNECTION=mongodb
DB_URI=mongodb://127.0.0.1:27017
DB_DATABASE=tap_terminal
MAIL_MAILER=log
FRONTEND_URL=http://localhost:4200   (opcional; ese es el valor por defecto)
```

Las secciones y los perfiles iniciales se crean con el seeder `AuthorizationSeeder` (ejecutar una sola vez en una base nueva).

## Frontend
```
cd frontend
npm install
npm start
```
Aplicación: `http://localhost:4200`

La dirección del backend se configura en **`frontend/src/environments/environment.ts`** y **`environment.development.ts`** (deben quedar iguales):
```ts
export const environment = {
  apiUrl: 'http://127.0.0.1:8000/api',
  backendUrl: 'http://127.0.0.1:8000'
};
```

## Probar la recuperación de contraseña en desarrollo
Con `MAIL_MAILER=log`, el enlace queda en `backend/storage/logs/laravel.log`. Ábrelo y busca `reset-password`, o desde `backend` ejecuta en PowerShell:

```
powershell -NoProfile -Command "$t = Get-Content storage\logs\laravel.log -Raw; $t = $t -replace '=\r?\n',''; $t = $t -replace '=3D','='; $t = $t -replace '&amp;','&'; [regex]::Matches($t,'http://localhost:4200/reset-password\?[A-Za-z0-9%=&_.-]+') | Select-Object -Last 1 | ForEach-Object { $_.Value }"
```

---

# 18. Solución de problemas (Windows)

| Problema | Solución |
|---|---|
| `php artisan serve` dice `Failed to listen ... (reason: ?)` | Comentar `PHP_CLI_SERVER_WORKERS` en `backend/.env` (`#PHP_CLI_SERVER_WORKERS=4`), o usar `php -S 127.0.0.1:8000 -t public` desde `backend` |
| Las fotos de usuario no se ven | Ejecutar `php artisan storage:link` y revisar la dirección en `environment.ts` |
| Un usuario antiguo no puede iniciar sesión | El correo se normaliza a minúsculas: editar al usuario para guardarlo en minúsculas |
| Las pruebas de backend modifican datos reales | Comprobar `DB_DATABASE=tap_terminal_test` en `backend/phpunit.xml` |

---

# 19. Variables de entorno

No deben publicarse contraseñas, tokens, claves de aplicación (`APP_KEY`), credenciales de MongoDB ni claves de correo. El repositorio incluye `backend/.env.example` sin valores reales; el archivo `.env` está excluido del control de versiones.

---

# 20. Autor

**Ing. Jose Manuel Lorenzo Martinez**

Proyecto presentado como parte del proceso de evaluación técnica / examen de admisión — Área de Desarrollo, Grupo TAP Terminal.
