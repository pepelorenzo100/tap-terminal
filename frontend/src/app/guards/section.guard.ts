/**
 * ============================================================
 * TAP TERMINAL - GUARD DE SECCIONES
 * ============================================================
 *
 * Archivo:
 *     frontend/src/app/guards/section.guard.ts
 *
 * ¿Qué es un guard?
 *     Una función que Angular ejecuta ANTES de abrir una ruta. Decide si
 *     el usuario puede entrar (true) o si hay que redirigirlo a otra
 *     pantalla (una dirección, "UrlTree").
 *
 * ¿Qué hace este guard?
 *     Lee el código de sección que pide la ruta (data.sectionCode, por
 *     ejemplo 'SEC-PRODUCTS') y comprueba que el usuario lo tenga entre
 *     sus secciones permitidas.
 *
 * IMPORTANTE:
 *     Este guard solo mejora la experiencia (oculta pantallas). La
 *     seguridad real está en el backend: el middleware
 *     CheckSectionPermission responde 403 aunque alguien se salte Angular.
 * ============================================================
 */

import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { AuthService } from '../services/auth.service';

export const sectionGuard: CanActivateFn = (route) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  // Código de la sección que exige esta ruta (vacío si no exige ninguna).
  const requiredSection = String(route.data?.['sectionCode'] ?? '').trim();

  // Ruta sin sección requerida: se permite siempre.
  if (!requiredSection) {
    return true;
  }

  // Secciones que ya están cargadas en memoria.
  const currentSections = authService.getSections();

  // Ya hay secciones: se decide de inmediato.
  if (currentSections.length > 0) {
    if (hasRequiredSection(currentSections, requiredSection)) {
      return true;
    }

    // Tiene sesión, pero su perfil no incluye esta sección.
    return router.createUrlTree(['/']);
  }

  // Sin secciones y sin token: no ha iniciado sesión.
  if (!authService.getToken()) {
    return router.createUrlTree(['/login']);
  }

  // Hay token pero aún no hay secciones (por ejemplo, al recargar la
  // página): se consulta /api/me para obtenerlas.
  return authService.me().pipe(
    map(() => {
      const sections = authService.getSections();

      if (hasRequiredSection(sections, requiredSection)) {
        return true;
      }

      return router.createUrlTree(['/']);
    }),
    catchError((error: unknown) => {
      console.error('Error al consultar /api/me desde el guard:', error);

      // El token ya no sirve: se limpia la sesión y se vuelve al login.
      authService.clearAuthenticationState();

      return of(router.createUrlTree(['/login']));
    })
  );
};

/**
 * Indica si el usuario tiene la sección requerida.
 * La comparación ignora mayúsculas, minúsculas y espacios.
 */
function hasRequiredSection(
  sections: ReturnType<AuthService['getSections']>,
  requiredSection: string
): boolean {
  const normalizedRequired = requiredSection.trim().toUpperCase();

  return sections.some((section) => {
    const sectionCode = String(section.code ?? '').trim().toUpperCase();

    return sectionCode === normalizedRequired;
  });
}
