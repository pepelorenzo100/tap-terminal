/**
 * ============================================================
 * TAP TERMINAL - PRUEBAS DEL DASHBOARD
 * ============================================================
 *
 * Archivo:
 *     frontend/src/app/pages/dashboard/dashboard.component.spec.ts
 *
 * Qué prueba:
 *     1. Que el componente se cree.
 *     2. Que muestre el encabezado "TAP Terminal".
 *     3. Que muestre las tarjetas de las secciones permitidas.
 *     4. Que OCULTE las tarjetas de las secciones no permitidas.
 *     5. Que "Mi perfil" siempre aparezca.
 *     6. Que consulte /api/me si todavía no hay secciones cargadas.
 *
 * Por qué se usa un AuthService falso:
 *     El Dashboard solo necesita saber qué secciones tiene el usuario.
 *     Con un servicio falso controlamos esa lista sin llamar al backend.
 * ============================================================
 */

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AuthService } from '../../services/auth.service';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent', () => {
  let component: DashboardComponent;
  let fixture: ComponentFixture<DashboardComponent>;
  let auth: jasmine.SpyObj<AuthService>;

  /** Convierte códigos ('SEC-USERS') en la lista de secciones del servicio. */
  const sections = (...codes: string[]) =>
    codes.map((code) => ({ code })) as never;

  /**
   * Crea el Dashboard para un usuario con las secciones indicadas.
   * Se llama dentro de cada prueba para poder cambiar los permisos.
   */
  const setup = async (userSections: never, token: string | null = 'token') => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', [
      'getSections',
      'getToken',
      'me'
    ]);

    auth.getSections.and.returnValue(userSections);
    auth.getToken.and.returnValue(token);

    // /api/me responde bien (el contenido no importa para estas pruebas).
    auth.me.and.returnValue(
      of(undefined) as unknown as ReturnType<AuthService['me']>
    );

    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }]
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  /** Busca un enlace del Dashboard por su dirección. */
  const link = (href: string) =>
    (fixture.nativeElement as HTMLElement).querySelector(`a[href="${href}"]`);

  it('should create', async () => {
    await setup(sections('SEC-PRODUCTS'));

    expect(component).toBeTruthy();
  });

  it('should display TAP Terminal heading', async () => {
    await setup(sections('SEC-PRODUCTS'));

    const heading = (fixture.nativeElement as HTMLElement).querySelector('h1');

    expect(heading?.textContent).toContain('TAP Terminal');
  });

  it('should contain the products link when the user has SEC-PRODUCTS', async () => {
    await setup(sections('SEC-PRODUCTS', 'SEC-USERS'));

    expect(link('/products')).toBeTruthy();
  });

  it('should contain the users link when the user has SEC-USERS', async () => {
    await setup(sections('SEC-PRODUCTS', 'SEC-USERS'));

    expect(link('/users')).toBeTruthy();
  });

  it('should hide the products link when the user lacks SEC-PRODUCTS', async () => {
    await setup(sections('SEC-USERS'));

    expect(link('/products')).toBeNull();
    expect(link('/users')).toBeTruthy();
  });

  it('should hide the users and profiles links when the user lacks them', async () => {
    await setup(sections('SEC-PRODUCTS'));

    expect(link('/users')).toBeNull();
    expect(link('/profiles')).toBeNull();
  });

  it('should always show the personal profile link', async () => {
    await setup(sections('SEC-PRODUCTS'));

    expect(link('/profile')).toBeTruthy();
  });

  it('should request /api/me when there are no sections but there is a session', async () => {
    await setup([] as never);

    // Al crear el componente ya se pidió /api/me una vez.
    expect(auth.me).toHaveBeenCalledTimes(1);
  });
});
