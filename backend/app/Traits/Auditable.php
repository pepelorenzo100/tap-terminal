<?php

declare(strict_types=1);

namespace App\Traits;

use App\Models\AuditLog;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Auth;

/**
 * ============================================================================
 * TRAIT Auditable: BITÁCORA AUTOMÁTICA DE CAMBIOS
 * ============================================================================
 *
 * Archivo: backend/app/Traits/Auditable.php
 *
 * ¿Qué es un trait?
 *   Un bloque de código reutilizable que se "pega" dentro de varias clases
 *   con la palabra `use`. Así no repetimos la misma lógica en cada modelo.
 *
 * ¿Qué hace este trait?
 *   Cada vez que un modelo (Product, User, AccessProfile...) se CREA, se
 *   EDITA o se ELIMINA, guarda un registro en la colección "audit_logs" con:
 *
 *       entity        -> de qué colección es (products, users...)
 *       entity_id     -> id del registro afectado
 *       action        -> create | update | delete
 *       old_values    -> cómo estaba ANTES
 *       new_values    -> cómo quedó DESPUÉS
 *       performed_by  -> quién lo hizo (usuario con sesión iniciada)
 *
 * ¿Cómo se activa?
 *   Dentro del modelo basta escribir:
 *
 *       class Product extends Model
 *       {
 *           use Auditable;
 *       }
 *
 *   Laravel ejecuta automáticamente el método bootAuditable() (la convención
 *   es "boot" + nombre del trait) y deja escuchando los eventos del modelo.
 *
 * SEGURIDAD:
 *   Los campos marcados como ocultos en el modelo (propiedad $hidden, por
 *   ejemplo "password") NUNCA se guardan en la bitácora, para que no se
 *   filtren hashes de contraseñas.
 */
trait Auditable
{
    /**
     * Registra los "oyentes" (listeners) de los eventos del modelo.
     */
    public static function bootAuditable(): void
    {
        // Evento: el registro se acaba de CREAR.
        // Antes: nada (null). Después: todos sus campos visibles.
        static::created(function ($model): void {
            self::registrarBitacora($model, 'create', null, $model->toArray());
        });

        // Evento: el registro se acaba de EDITAR.
        static::updated(function ($model): void {
            // getChanges() devuelve SOLO los campos que cambiaron (con su valor nuevo).
            $nuevos = $model->getChanges();

            // getOriginal() devuelve el registro completo como estaba antes.
            // Nos quedamos únicamente con los campos que cambiaron, para que
            // "antes" y "después" se puedan comparar campo por campo.
            $anteriores = array_intersect_key($model->getOriginal(), $nuevos);

            // Quitamos los campos ocultos (ej. password) de ambos lados.
            $ocultos = $model->getHidden();

            self::registrarBitacora(
                $model,
                'update',
                Arr::except($anteriores, $ocultos),
                Arr::except($nuevos, $ocultos)
            );
        });

        // Evento: el registro se acaba de ELIMINAR.
        // Antes: todos sus campos visibles. Después: nada (null).
        static::deleted(function ($model): void {
            self::registrarBitacora($model, 'delete', $model->toArray(), null);
        });
    }

    /**
     * Crea el renglón de bitácora en la colección audit_logs.
     *
     * @param mixed                     $model     Registro que cambió.
     * @param string                    $action    create | update | delete
     * @param array<string, mixed>|null $oldValues Estado anterior.
     * @param array<string, mixed>|null $newValues Estado actual.
     */
    protected static function registrarBitacora(
        $model,
        string $action,
        ?array $oldValues,
        ?array $newValues
    ): void {
        AuditLog::create([
            'entity'       => $model->getTable() ?? class_basename($model),
            'entity_id'    => (string) $model->getKey(),
            'action'       => $action,
            'old_values'   => $oldValues,
            'new_values'   => $newValues,
            // Auth::id() es null si no hay usuario con sesión
            // (por ejemplo al ejecutar seeders o pruebas automáticas).
            'performed_by' => Auth::id(),
        ]);
    }
}
