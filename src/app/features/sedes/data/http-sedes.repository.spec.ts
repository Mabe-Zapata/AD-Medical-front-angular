import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { APP_SETTINGS } from '../../../core/config/app-settings';
import { HttpSedesRepository } from './http-sedes.repository';

describe('HttpSedesRepository', () => {
  let repository: HttpSedesRepository;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_SETTINGS, useValue: { apiBaseUrl: '/api/v1' } },
        HttpSedesRepository,
      ],
    });
    repository = TestBed.inject(HttpSedesRepository);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('translates the Spanish list into English entities, offices included', async () => {
    const promise = repository.listSedes();
    const req = http.expectOne('/api/v1/admin/sedes');
    expect(req.request.method).toBe('GET');
    req.flush({
      items: [
        {
          id: 's1',
          nombre: 'Sede Norte',
          direccion: null,
          activo: true,
          consultorios: [{ id: 'o1', nombre: 'Consultorio 1', activo: false }],
        },
      ],
    });

    expect(await promise).toEqual([
      {
        id: 's1',
        name: 'Sede Norte',
        address: null,
        active: true,
        latitude: null, longitude: null, offices: [{ id: 'o1', name: 'Consultorio 1', active: false }],
      },
    ]);
  });

  it('sends only the fields that changed on a sede', async () => {
    const promise = repository.updateSede('s1', { active: false });
    const req = http.expectOne('/api/v1/admin/sedes/s1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ activo: false });
    req.flush({});
    await promise;
  });

  it('sends a null address as a clear', async () => {
    const promise = repository.updateSede('s1', { address: null });
    const req = http.expectOne('/api/v1/admin/sedes/s1');
    expect(req.request.body).toEqual({ direccion: null });
    req.flush({});
    await promise;
  });

  it('finds the new consultorio id by its name in the returned sede', async () => {
    const promise = repository.createOffice('s1', 'Consultorio 2');
    const req = http.expectOne('/api/v1/admin/sedes/s1/consultorios');
    expect(req.request.body).toEqual({ nombre: 'Consultorio 2' });
    req.flush({
      id: 's1',
      nombre: 'Sede',
      direccion: null,
      activo: true,
      consultorios: [
        { id: 'o1', nombre: 'Consultorio 1', activo: true },
        { id: 'o2', nombre: 'Consultorio 2', activo: true },
      ],
    });
    expect(await promise).toBe('o2');
  });

  it('keeps the backend business code, so the screen can explain a blocked deactivation', async () => {
    const promise = repository.updateSede('s1', { active: false });
    const req = http.expectOne('/api/v1/admin/sedes/s1');
    req.flush(
      { detail: 'There are future appointments', code: 'CITAS_FUTURAS', correlation_id: 'c-1' },
      { status: 409, statusText: 'Conflict' },
    );

    await expect(promise).rejects.toMatchObject({ kind: 'conflict', code: 'CITAS_FUTURAS', status: 409 });
  });

  it('maps a 422 to a validation error', async () => {
    const promise = repository.createSede({ name: 'x', address: null });
    const req = http.expectOne('/api/v1/admin/sedes');
    req.flush({ detail: 'Invalid fields: nombre' }, { status: 422, statusText: 'Unprocessable Entity' });
    await expect(promise).rejects.toMatchObject({ kind: 'validation' });
  });
});

describe('HttpSedesRepository map position', () => {
  let repository: HttpSedesRepository;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_SETTINGS, useValue: { apiBaseUrl: '/api/v1' } },
        HttpSedesRepository,
      ],
    });
    repository = TestBed.inject(HttpSedesRepository);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the position with a new sede only when there is one', async () => {
    const promise = repository.createSede({
      name: 'Sede Norte',
      address: 'Av. del Parque 480',
      latitude: -0.2201,
      longitude: -78.5123,
    });
    const req = http.expectOne('/api/v1/admin/sedes');
    expect(req.request.body).toEqual({
      nombre: 'Sede Norte',
      direccion: 'Av. del Parque 480',
      latitud: -0.2201,
      longitud: -78.5123,
    });
    req.flush({ id: 's9', nombre: 'Sede Norte', direccion: null, activo: true, consultorios: [] });
    expect(await promise).toBe('s9');
  });

  it('reads the stored position, and an unplaced sede stays unplaced', async () => {
    const promise = repository.listSedes();
    http.expectOne('/api/v1/admin/sedes').flush({
      items: [
        {
          id: 's1',
          nombre: 'Placed',
          direccion: null,
          activo: true,
          consultorios: [],
          latitud: -0.2201,
          longitud: -78.5123,
        },
        { id: 's2', nombre: 'Unplaced', direccion: null, activo: true, consultorios: [] },
      ],
    });
    const sedes = await promise;
    expect(sedes.find((s) => s.id === 's1')).toMatchObject({ latitude: -0.2201, longitude: -78.5123 });
    expect(sedes.find((s) => s.id === 's2')).toMatchObject({ latitude: null, longitude: null });
  });

  it('sends the position only when it changes, as a pair', async () => {
    const promise = repository.updateSede('s1', { latitude: null, longitude: null });
    const req = http.expectOne('/api/v1/admin/sedes/s1');
    expect(req.request.body).toEqual({ latitud: null, longitud: null });
    req.flush({ id: 's1', nombre: 'Sede', direccion: null, activo: true, consultorios: [] });
    await promise;
  });
});

describe('HttpSedesRepository without a map position', () => {
  it('does not send the coordinate fields when the sede is not placed', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_SETTINGS, useValue: { apiBaseUrl: '/api/v1' } },
        HttpSedesRepository,
      ],
    });
    const repository = TestBed.inject(HttpSedesRepository);
    const http = TestBed.inject(HttpTestingController);

    const promise = repository.createSede({ name: 'Sede Sur', address: null, latitude: null, longitude: null });
    const req = http.expectOne('/api/v1/admin/sedes');
    expect(req.request.body).toEqual({ nombre: 'Sede Sur', direccion: null });
    req.flush({ id: 's3', nombre: 'Sede Sur', direccion: null, activo: true, consultorios: [] });
    await promise;
    http.verify();
  });
});
