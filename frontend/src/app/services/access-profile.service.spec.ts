/**
 * ============================================================
 * TAP TERMINAL - PRUEBAS DE AccessProfileService
 * ============================================================
 *
 * Archivo:
 *     frontend/src/app/services/access-profile.service.spec.ts
 *
 * Qué prueba:
 *     Que el servicio de perfiles de autorización se pueda crear.
 *
 * Por qué se necesita provideHttpClient():
 *     AccessProfileService usa HttpClient para hablar con Laravel.
 *     En una prueba Angular no lo trae por defecto, así que hay que
 *     registrarlo; si no, falla con "No provider for HttpClient!".
 *
 * Por qué provideHttpClientTesting():
 *     Reemplaza el cliente HTTP real por uno falso. Así la prueba
 *     nunca se comunica con el servidor de verdad.
 * ============================================================
 */

import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AccessProfileService } from './access-profile.service';

describe('AccessProfileService', () => {
  /** Instancia del servicio que se está probando. */
  let service: AccessProfileService;

  /** Se ejecuta antes de CADA prueba: prepara un entorno limpio. */
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });

    service = TestBed.inject(AccessProfileService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
