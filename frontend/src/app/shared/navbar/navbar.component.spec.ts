/**
 * ============================================================
 * TAP TERMINAL - PRUEBAS DEL NAVBAR
 * ============================================================
 *
 * Archivo:
 *     frontend/src/app/shared/navbar/navbar.component.spec.ts
 *
 * Qué prueba:
 *     1. Que el componente se cree.
 *     2. Que se muestre el enlace de Productos.
 *     3. Que se muestre el enlace de Usuarios.
 *     4. Que se muestre el botón de cerrar sesión.
 *     5. Que reconozca el estado autenticado.
 *
 * Por qué se usa un servicio falso (mock):
 *     El navbar solo necesita saber si hay sesión y qué secciones puede
 *     ver el usuario. En vez del AuthService real (que llama a la API),
 *     usamos un objeto sencillo con las respuestas que queremos.
 *     El AuthService real se prueba por separado.
 * ============================================================
 */

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { NavbarComponent } from './navbar.component';

describe('NavbarComponent', () => {
  let component: NavbarComponent;
  let fixture: ComponentFixture<NavbarComponent>;

  /**
   * AuthService falso.
   *   - isAuthenticated: simula que hay una sesión iniciada.
   *   - hasSection:      simula que el usuario tiene TODAS las secciones
   *                      (así el menú muestra todos los enlaces).
   *   - logout / clearToken: espías para poder comprobar si se llaman.
   */
  const authServiceMock = {
    isAuthenticated: () => true,
    hasSection: (_sectionCode: string) => true,
    logout: jasmine.createSpy('logout'),
    clearToken: jasmine.createSpy('clearToken')
  };

  /** Se ejecuta antes de CADA prueba: crea el navbar con el servicio falso. */
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authServiceMock }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(NavbarComponent);
    component = fixture.componentInstance;

    // Dibuja el navbar por primera vez.
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should contain the products link', () => {
    const compiled = fixture.nativeElement as HTMLElement;

    const productsLink = compiled.querySelector('a[routerLink="/products"]');

    expect(productsLink).toBeTruthy();
  });

  it('should contain the users link', () => {
    const compiled = fixture.nativeElement as HTMLElement;

    const usersLink = compiled.querySelector('a[routerLink="/users"]');

    expect(usersLink).toBeTruthy();
  });

  it('should contain the logout button', () => {
    const compiled = fixture.nativeElement as HTMLElement;

    const logoutButton = compiled.querySelector('button.navbar-logout');

    expect(logoutButton).toBeTruthy();
  });

  it('should detect authenticated state', () => {
    expect(component.isAuthenticated).toBeTrue();
  });
});
