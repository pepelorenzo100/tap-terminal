/**
 * ============================================================================
 * PRUEBAS UNITARIAS DEL GUARD DE SECCIONES (Angular + Jasmine)
 * ============================================================================
 *
 * Archivo: frontend/src/app/guards/section.guard.spec.ts
 *
 * ¿Qué es un guard?
 *   Es una función que Angular ejecuta ANTES de abrir una ruta. Decide si el
 *   usuario puede entrar (devuelve true) o si hay que redirigirlo a otra
 *   pantalla (devuelve una dirección, "UrlTree").
 *
 * ¿Qué hace sectionGuard?
 *   Lee el código de sección que pide la ruta (por ejemplo 'SEC-PRODUCTS') y
 *   comprueba si el usuario lo tiene entre sus secciones permitidas.
 *
 * ¿Qué es una prueba unitaria?
 *   Prueba una sola pieza aislada. Aquí NO se usa el servidor real: el
 *   AuthService se reemplaza por un "espía" (spy) al que le decimos qué
 *   devolver en cada caso.
 *
 * Cómo ejecutarlo (desde la carpeta frontend):
 *   npm test -- --watch=false --browsers=ChromeHeadless
 */
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter
} from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { sectionGuard } from './section.guard';
import { AuthService } from '../services/auth.service';

describe('sectionGuard', () => {
  /** AuthService falso: nosotros controlamos lo que devuelve. */
  let auth: jasmine.SpyObj<AuthService>;

  /** Router real de Angular, solo se usa para convertir redirecciones a texto. */
  let router: Router;

  /**
   * Crea una lista de secciones a partir de sus códigos.
   * Ejemplo: sections('SEC-USERS') -> [{ code: 'SEC-USERS' }]
   */
  const sections = (...codes: string[]) =>
    codes.map((code) => ({ code })) as never;

  /**
   * Ejecuta el guard como lo haría Angular.
   * @param sectionCode Código de sección que declara la ruta (opcional).
   */
  const run = (sectionCode?: string) => {
    const route = {
      data: sectionCode === undefined ? {} : { sectionCode }
    } as unknown as ActivatedRouteSnapshot;

    return TestBed.runInInjectionContext(() =>
      sectionGuard(route, {} as RouterStateSnapshot)
    );
  };

  /** Convierte una redirección (UrlTree) en texto, por ejemplo '/login'. */
  const urlOf = (result: unknown): string =>
    router.serializeUrl(result as UrlTree);

  /** Se ejecuta antes de CADA prueba: prepara el entorno limpio. */
  beforeEach(() => {
    // El guard escribe mensajes con console.log; los silenciamos aquí
    // para que no ensucien la salida de las pruebas.
    spyOn(console, 'log');
    spyOn(console, 'error');

    // AuthService falso con solo los métodos que usa el guard.
    auth = jasmine.createSpyObj<AuthService>('AuthService', [
      'getSections',
      'getToken',
      'me',
      'clearAuthenticationState'
    ]);

    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }]
    });

    router = TestBed.inject(Router);
  });

  it('permite la ruta cuando no declara sectionCode', () => {
    // Una ruta sin sección requerida es pública: siempre se permite.
    expect(run()).toBeTrue();
  });

  it('permite la ruta si la sección está en las secciones cargadas', () => {
    auth.getSections.and.returnValue(sections('SEC-PRODUCTS', 'SEC-USERS'));

    expect(run('SEC-PRODUCTS')).toBeTrue();
  });

  it('compara el código sin distinguir mayúsculas ni espacios', () => {
    auth.getSections.and.returnValue(sections('SEC-PRODUCTS'));

    expect(run('  sec-products ')).toBeTrue();
  });

  it('redirige a / si el usuario no tiene la sección', () => {
    auth.getSections.and.returnValue(sections('SEC-USERS'));

    expect(urlOf(run('SEC-PRODUCTS'))).toBe('/');
  });

  it('redirige a /login si no hay secciones ni token', () => {
    auth.getSections.and.returnValue([] as never);
    auth.getToken.and.returnValue(null);

    expect(urlOf(run('SEC-PRODUCTS'))).toBe('/login');
  });

  it('consulta /api/me cuando hay token pero aún no hay secciones y permite el acceso', (done) => {
    // 1ª llamada a getSections: vacío. 2ª (después de /api/me): con la sección.
    auth.getSections.and.returnValues([] as never, sections('SEC-PRODUCTS'));
    auth.getToken.and.returnValue('token');
    
    // /api/me responde bien: para esta prueba el contenido no importa,
    // solo que la petición termine con éxito.
    auth.me.and.returnValue(
      of(undefined) as unknown as ReturnType<AuthService['me']>
    );

    (run('SEC-PRODUCTS') as Observable<boolean | UrlTree>).subscribe((r) => {
      expect(r).toBeTrue();
      expect(auth.me).toHaveBeenCalledTimes(1);
      done(); // avisa a Jasmine que la prueba asíncrona terminó
    });
  });

  it('limpia la sesión y redirige a /login si /api/me falla', (done) => {
    auth.getSections.and.returnValue([] as never);
    auth.getToken.and.returnValue('token');
    auth.me.and.returnValue(throwError(() => new Error('401')));

    (run('SEC-PRODUCTS') as Observable<boolean | UrlTree>).subscribe((r) => {
      expect(auth.clearAuthenticationState).toHaveBeenCalled();
      expect(urlOf(r)).toBe('/login');
      done();
    });
  });
});
