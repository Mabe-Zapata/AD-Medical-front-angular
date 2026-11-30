# Medilo · Sistema interno (Angular)

Aplicación para el personal del laboratorio (médicos, laboratoristas y administradores). Los pacientes
usan el portal en Flutter. La interfaz está en español y el código en inglés.

## Qué hace hoy

- **Inicio de sesión propio** contra `POST /api/v1/auth/login` y `GET /api/v1/me`. Si la cuenta es solo de
  paciente, se rechaza y no se guarda nada. La sesión vive en `sessionStorage` y termina sola cuando
  vence el token (15 minutos) o cuando la API responde 401.
- **Conocimiento clínico** (`/conocimiento`), el único módulo del backend que ya está completo de punta a punta:
  analitos, referencias validadas por fecha, borradores de referencia y de regla, y validación.

Se muestra u oculta cada pantalla según los permisos de `/me`, pero eso es solo experiencia de uso: el
backend autoriza cada solicitud.

| Permiso | Qué habilita |
|---|---|
| `conocimiento.leer` | Ver analitos y referencias |
| `conocimiento.administrar` | Crear analitos, borradores de referencia y reglas |
| `conocimiento.validar` | Validar borradores |

## Cómo correrlo

```bash
npm install
npm start        # http://localhost:4200
npm test         # pruebas unitarias (Vitest)
npm run build    # compilación de producción
```

`npm start` redirige `/api` al backend en `http://localhost:5000` (`proxy.conf.json`), así no hace falta
tocar CORS. Para apuntar a otro backend, cambia el `target` del proxy.

## Arquitectura

Organizada por funcionalidad (screaming) con capas limpias dentro de cada una. Las dependencias apuntan
hacia el dominio: `presentation → domain ← data`.

```
src/app/
  app.providers.ts   raíz de composición: qué adaptador implementa cada puerto
  app.interceptor.ts agrega el token y cierra la sesión ante un 401
  core/              errores, configuración, mapeo de errores HTTP
  shared/presentation/  átomos (banner, chip, logo) y textos de error en español
  shell/             marco de las páginas con sesión
  features/
    auth/ knowledge/ home/
      domain/        entidades, puertos, casos de uso y políticas (TypeScript puro, sin Angular)
      data/          repositorios HTTP y almacenamiento
      presentation/  páginas (contenedores) y widgets (presentacionales)
```

Para cambiar un backend o un almacenamiento se cambia una línea en `app.providers.ts`.

## Limitaciones del backend que se reflejan aquí

El backend aún no ofrece lo necesario para los demás módulos, por eso aparecen como «Próximamente»:

- No hay listados de órdenes, ni de pacientes, ni de tipos de prueba: registrar resultados o crear órdenes
  exige conocer los `id`.
- La API **no lista borradores** de referencias ni de reglas, ni fuentes. Por eso existe la pestaña
  «Borradores», que recuerda los creados en esta sesión del navegador y permite validar por `id`.
- En desarrollo, el formulario de referencias propone la fuente sintética de la semilla del backend
  (`f0000000-0000-4000-8000-000000000001`). En producción el campo queda vacío.

## Revisión antes de confirmar una orden

Confirmar una orden exige que el laboratorio haya revisado la interpretación de cada resultado y que el médico que la ordenó haya registrado su revisión y decidido sobre cada hallazgo sugerido. Si falta algo, el backend responde 409 con un `code` estable (`LAB_REVIEW_PENDING` o `MEDICAL_REVIEW_PENDING`), y la pantalla lo explica con un mensaje propio (`features/orders/presentation/confirm-failure.ts`), sin mostrar el texto técnico. Las órdenes pedidas por el paciente no tienen médico: solo requieren la revisión del laboratorio. El mismo criterio protege el informe PDF que se descarga desde el portal del paciente.

## Modo de solo lectura

Cuando la API responde `503` con `code: READ_ONLY_MODE` (su base principal no responde), el shell muestra un aviso y lo quita con la primera respuesta válida de la API.

**Brecha:** el aviso no dice a qué base apunta la contingencia (Supabase o MongoDB Atlas). El `503` no trae ese dato; el backend tiene que agregarlo al error (solo el nombre lógico, sin hosts ni credenciales). Cuando lo haga, este aviso lo muestra y se quita esta brecha.

## Cuentas de prueba

Un backend con la migración `0007` (pendiente de merge, `APP_ENV` distinto de producción) trae `medico1@test.com` y `administrador1@test.com` con la contraseña `Password123`, y `laboratorista1@test.com` con `Password1`. Cada una ve solo los módulos de su rol.

## Sucursales en el mapa

- El formulario de sucursal busca direcciones con **Photon** (datos de OpenStreetMap, photon.komoot.io), sin clave. Busca primero dentro de Quito (bbox) y, si no hay coincidencias, en todo el mapa. Photon no admite `lang=es` (responde 400), por eso no se envía. Es un servicio público con límites de uso: en producción conviene un Photon propio. La búsqueda sale con etch y **sin** el token de sesión.
- El mapa muestra las teselas de OpenStreetMap con Leaflet, con su atribución.
- Las coordenadas viajan a la API como latitud y longitud, solo cuando la sucursal tiene ubicación. Necesitan el backend con latitud/longitud y GET /public/sedes (PR MedicalBooking-AD-Backend#132). Contra un backend anterior, la sucursal se guarda sin ubicación.
- Brecha: el mapa del portal del paciente (Flutter) toma las sedes del backend desde su PR de catálogo; hasta que esté en develop, sigue mostrando las sedes de muestra.