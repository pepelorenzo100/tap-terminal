/**
 * ============================================================
 * TAP TERMINAL - PRUEBAS DE ProductService
 * ============================================================
 *
 * Archivo:
 *     frontend/src/app/services/product.service.spec.ts
 *
 * Qué prueba (sin usar el servidor Laravel real):
 *     1. Que el servicio se cree.
 *     2. Obtener todos los productos      -> GET    /api/products
 *     3. Obtener un producto por id       -> GET    /api/products/{id}
 *     4. Crear un producto                -> POST   /api/products
 *     5. Actualizar un producto           -> PUT    /api/products/{id}
 *     6. Eliminar un producto             -> DELETE /api/products/{id}
 *
 * Cómo funciona:
 *     HttpClientTesting intercepta las peticiones y nosotros
 *     respondemos con datos inventados (flush).
 *
 * Nota sobre la dirección del servidor:
 *     Las pruebas buscan la petición por su MÉTODO y por cómo TERMINA
 *     la dirección ("/api/products"). Así siguen funcionando aunque
 *     cambies el puerto o la dirección base del backend.
 * ============================================================
 */

import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Product } from '../models/product';
import { ProductService } from './product.service';

describe('ProductService', () => {
  let service: ProductService;
  let httpTesting: HttpTestingController;

  /**
   * Busca UNA petición con el método indicado cuya dirección termine en
   * "path". Falla si no existe o si hay más de una.
   */
  const expectRequest = (method: string, path: string): TestRequest =>
    httpTesting.expectOne(
      (request) => request.method === method && request.url.endsWith(path)
    );

  /** Se ejecuta antes de CADA prueba. */
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });

    service = TestBed.inject(ProductService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  /** Se ejecuta después de CADA prueba: no deben quedar peticiones pendientes. */
  afterEach(() => {
    httpTesting.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should get all products', () => {
    const mockProducts: Product[] = [
      { id: '1', code: 'PROD-001', name: 'Válvula de prueba', brand: 'TAP', price: 250 },
      { id: '2', code: 'PROD-002', name: 'Bomba de prueba', brand: 'TAP', price: 450 }
    ];

    service.getProducts().subscribe((products) => {
      expect(products).toEqual(mockProducts);
    });

    // Responde con los productos de prueba.
    expectRequest('GET', '/api/products').flush(mockProducts);
  });

  it('should get one product by id', () => {
    const productId = '123';

    const mockProduct: Product = {
      id: productId,
      code: 'PROD-123',
      name: 'Válvula de prueba',
      brand: 'TAP',
      price: 250
    };

    service.getProduct(productId).subscribe((product) => {
      expect(product).toEqual(mockProduct);
    });

    expectRequest('GET', `/api/products/${productId}`).flush(mockProduct);
  });

  it('should create a product', () => {
    // El código y el id NO se envían: los genera Laravel.
    const productData: Product = {
      name: 'Producto nuevo',
      brand: 'TAP',
      price: 350
    };

    const createdProduct: Product = {
      id: '456',
      code: 'PROD-456',
      name: 'Producto nuevo',
      brand: 'TAP',
      price: 350
    };

    service.createProduct(productData).subscribe((product) => {
      expect(product).toEqual(createdProduct);
    });

    const request = expectRequest('POST', '/api/products');

    // Se comprueba exactamente lo que se envía al backend.
    expect(request.request.body).toEqual({
      name: 'Producto nuevo',
      brand: 'TAP',
      price: 350
    });

    request.flush(createdProduct);
  });

  it('should update a product', () => {
    const productId = '123';

    const productData: Product = {
      id: productId,
      name: 'Producto actualizado',
      brand: 'TAP',
      price: 500
    };

    const updatedProduct: Product = {
      id: productId,
      code: 'PROD-123',
      name: 'Producto actualizado',
      brand: 'TAP',
      price: 500
    };

    service.updateProduct(productId, productData).subscribe((product) => {
      expect(product).toEqual(updatedProduct);
    });

    const request = expectRequest('PUT', `/api/products/${productId}`);

    // El id va en la dirección, no en el cuerpo de la petición.
    expect(request.request.body).toEqual({
      name: 'Producto actualizado',
      brand: 'TAP',
      price: 500
    });

    request.flush(updatedProduct);
  });

  it('should delete a product', () => {
    const productId = '123';

    let completed = false;

    service.deleteProduct(productId).subscribe({
      next: () => {
        completed = true;
      },
      error: (error) => {
        fail(`La eliminación produjo un error: ${error}`);
      }
    });

    // deleteProduct devuelve Observable<void>: se responde sin contenido.
    expectRequest('DELETE', `/api/products/${productId}`).flush(null);

    expect(completed).toBeTrue();
  });
});
