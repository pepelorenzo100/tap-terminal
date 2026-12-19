/**
 * ============================================================
 * TAP TERMINAL - PRUEBAS DE ProfilesComponent
 * ============================================================
 *
 * Archivo:
 *     frontend/src/app/pages/profiles/profiles.component.spec.ts
 *
 * Qué prueba:
 *     Que la pantalla de perfiles de autorización se pueda crear.
 *
 * Proveedores que necesita la prueba:
 *     - provideHttpClient + provideHttpClientTesting: el componente usa
 *       servicios que llaman a la API; aquí el cliente HTTP es falso.
 *     - provideRouter([]): por si el componente o sus servicios usan el
 *       enrutador de Angular (sin definir rutas reales).
 * ============================================================
 */

import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ProfilesComponent } from './profiles.component';

describe('ProfilesComponent', () => {
  let component: ProfilesComponent;
  let fixture: ComponentFixture<ProfilesComponent>;

  /** Se ejecuta antes de CADA prueba: crea el componente. */
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfilesComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ProfilesComponent);
    component = fixture.componentInstance;

    // Ejecuta ngOnInit y dibuja la pantalla por primera vez.
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
