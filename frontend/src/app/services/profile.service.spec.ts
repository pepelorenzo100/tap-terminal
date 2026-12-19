/**
 * ============================================================
 * TAP TERMINAL - PRUEBAS DE ProfileService
 * ============================================================
 *
 * Archivo:
 *     frontend/src/app/services/profile.service.spec.ts
 *
 * Qué prueba:
 *     Que el servicio del perfil personal se pueda crear.
 *
 * Por qué se necesitan provideHttpClient() y provideHttpClientTesting():
 *     ProfileService usa HttpClient. En las pruebas hay que registrarlo
 *     (provideHttpClient) y sustituirlo por uno falso
 *     (provideHttpClientTesting) para no llamar al servidor real.
 * ============================================================
 */

import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ProfileService } from './profile.service';

describe('ProfileService', () => {
  /** Instancia del servicio que se está probando. */
  let service: ProfileService;

  /** Se ejecuta antes de CADA prueba: prepara un entorno limpio. */
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });

    service = TestBed.inject(ProfileService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
