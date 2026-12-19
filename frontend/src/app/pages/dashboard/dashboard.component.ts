/**
 * ============================================================
 * TAP TERMINAL - DASHBOARD
 * ============================================================
 *
 * Archivo:
 *     frontend/src/app/pages/dashboard/dashboard.component.ts
 *
 * Responsabilidad:
 *     Pantalla de inicio después del login. Muestra accesos
 *     directos SOLO a las secciones que el usuario tiene
 *     permitidas en sus perfiles de autorización.
 *
 * Cómo decide qué tarjetas mostrar:
 *     1. Cada tarjeta indica qué sección exige (por ejemplo
 *        'SEC-PRODUCTS').
 *     2. AuthService entrega las secciones del usuario.
 *     3. Se muestran únicamente las tarjetas cuya sección esté
 *        en esa lista. La tarjeta "Mi perfil" no exige sección.
 *
 * IMPORTANTE:
 *     Ocultar tarjetas mejora la experiencia, pero no es la
 *     seguridad real. El backend (middleware CheckSectionPermission)
 *     responde 403 aunque alguien escriba la dirección a mano.
 * ============================================================
 */

import { Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../services/auth.service';

/**
 * Datos de una tarjeta de acceso rápido.
 */
interface DashboardCard {
  /** Sección que exige la tarjeta. Vacío = visible para todos. */
  sectionCode: string;

  /** Título de la tarjeta. */
  title: string;

  /** Descripción corta. */
  description: string;

  /** Ruta de Angular a la que lleva. */
  route: string;

  /** Texto del enlace. */
  linkText: string;
}

/**
 * Lista de todas las tarjetas posibles, en el orden en que se muestran.
 */
const DASHBOARD_CARDS: DashboardCard[] = [
  {
    sectionCode: 'SEC-PRODUCTS',
    title: 'Productos',
    description: 'Administrar productos registrados en el sistema.',
    route: '/products',
    linkText: 'Ir a productos →'
  },
  {
    sectionCode: 'SEC-USERS',
    title: 'Usuarios',
    description: 'Administrar los usuarios registrados en el sistema.',
    route: '/users',
    linkText: 'Ir a usuarios →'
  },
  {
    sectionCode: 'SEC-PROFILES',
    title: 'Perfiles',
    description: 'Administrar los perfiles de autorización y sus secciones.',
    route: '/profiles',
    linkText: 'Ir a perfiles →'
  },
  {
    // Sin sección: todo usuario con sesión puede ver su propio perfil.
    sectionCode: '',
    title: 'Mi perfil',
    description: 'Consultar y actualizar tu información personal.',
    route: '/profile',
    linkText: 'Ir a mi perfil →'
  }
];

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css'
})
export class DashboardComponent implements OnInit {

  /** Tarjetas que el usuario actual puede ver. La plantilla las recorre. */
  visibleCards: DashboardCard[] = [];

  constructor(private readonly authService: AuthService) {}

  /**
   * Al abrir la pantalla se calculan las tarjetas visibles. Si todavía no
   * hay secciones cargadas (por ejemplo, al recargar la página) pero sí hay
   * sesión, se consultan al backend con /api/me y se recalcula.
   */
  ngOnInit(): void {
    const hasSections = this.updateVisibleCards();

    if (!hasSections && this.authService.getToken()) {
      this.authService.me().subscribe({
        next: () => {
          this.updateVisibleCards();
        },
        error: (error: unknown) => {
          console.error('No fue posible cargar las secciones:', error);
        }
      });
    }
  }

  /**
   * Filtra las tarjetas según las secciones del usuario.
   * Devuelve true si el usuario ya tiene secciones cargadas.
   */
  private updateVisibleCards(): boolean {
    const sections = this.authService.getSections();

    // Códigos permitidos, sin espacios y en mayúsculas.
    const allowedCodes = new Set(
      sections.map((section) =>
        String(section.code ?? '').trim().toUpperCase()
      )
    );

    this.visibleCards = DASHBOARD_CARDS.filter(
      (card) => !card.sectionCode || allowedCodes.has(card.sectionCode)
    );

    return sections.length > 0;
  }
}
