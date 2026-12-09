---
title: Deploy
---

# Deploy

**Producción:** [conciergo.cristiancode.dev](https://conciergo.cristiancode.dev), desde el 9 de diciembre de 2026. Corre en el hosting propio del autor: un Mac que compila cada push a `main` y mantiene la app como un proceso Node. Cloudflare sirve el nombre y reenvía cada petición a ese proceso, que entrega la web, la API y Socket.io desde el mismo dominio, así que no hace falta CORS entre ellas.

Antes estaba en Vercel, en `conciergo-sigma.vercel.app`. Ese alias dejó de existir (404 `DEPLOYMENT_NOT_FOUND`) y la app se movió aquí.

## Qué pasa con `main`

| Paso      | Configuración                                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cuándo    | Cada push a `main`; el hosting revisa la rama cada pocos segundos                                                                                       |
| Instalar  | `corepack pnpm install --frozen-lockfile` (pnpm no está en el PATH del build; corepack usa la versión de `packageManager`)                              |
| Compilar  | `corepack pnpm --filter @workspace/conciergo run build && corepack pnpm --filter @workspace/api-server run build`                                       |
| Arrancar  | `NODE_ENV=production STATIC_DIR=artifacts/conciergo/dist/public node --enable-source-maps artifacts/api-server/dist/index.mjs`                          |
| Estáticos | Los sirve el mismo servidor: `/assets/*` con caché de un año (llevan hash), el resto sin caché y cualquier ruta que no es fichero devuelve `index.html` |
| API       | `/api/*`, la app Express de `dist/app.mjs` dentro del servidor de `dist/index.mjs`                                                                      |

El build de producción no ejecuta el typecheck, así que un error de tipos no bloquea el deploy. El proxy corta una petición a los 26 segundos aproximadamente.

`vercel.json` y `api/index.js` siguen en el repo por si se vuelve a Vercel; el hosting actual lee de `vercel.json` solo avisos.

## Variables de entorno

| Variable                   | Lado  | Para                                                                                           |
| -------------------------- | ----- | ---------------------------------------------------------------------------------------------- |
| `DATABASE_URL`             | API   | La cadena de conexión de Neon, con pooling                                                     |
| `NEON_AUTH_BASE_URL`       | API   | El JWKS y el emisor de los tokens (`NEON_AUTH_URL` también vale)                               |
| `VITE_NEON_AUTH_URL`       | Front | El cliente de Neon Auth. Tiene un valor por defecto en `src/lib/auth.ts`                       |
| `VITE_GOOGLE_MAPS_API_KEY` | Front | La clave de Maps. Es pública por naturaleza: conviene restringirla por dominio en Google Cloud |
| `STATIC_DIR`               | API   | La carpeta de la web compilada. Va en el comando de arranque                                   |
| `LOG_LEVEL`                | API   | Opcional, `info` por defecto                                                                   |

Las `VITE_*` se escriben en el JavaScript durante el build: cambiarlas exige un deploy nuevo. `VITE_GOOGLE_MAPS_API_KEY` no está puesta (tampoco lo estaba en Vercel), así que el mapa muestra «Clave de API de Google Maps no configurada».

La base de datos y Neon Auth son el proyecto Neon `concert-connect-eu`, en Frankfurt. Neon Auth confía en `https://conciergo.cristiancode.dev`; un dominio nuevo tiene que añadirse ahí para que el login redirija bien.

## Lo que falta

- **WebSocket.** El servidor de Socket.io responde y abre sesión por polling, pero el proxy público rechaza la subida a WebSocket (400). El cliente pide WebSocket primero, así que el chat en vivo no está comprobado en producción; si no llega, el mensaje aparece al refrescar (ver [Arquitectura](./03-architecture.md#cómo-llega-un-mensaje)).
- **Migraciones en el deploy.** El esquema se aplica a mano con `drizzle-kit push` antes de desplegar código que lo necesite.
- **Disponibilidad.** La app depende de que el Mac esté encendido.

## En local

`.env.example` lista las variables, pero nada carga un `.env` de la raíz: la API lee `process.env` tal cual, y Vite solo lee los `.env` de `artifacts/conciergo`. Lo más simple es exportarlas en cada terminal:

```bash
pnpm install
# terminal 1: DATABASE_URL y NEON_AUTH_BASE_URL exportadas
pnpm --filter @workspace/api-server run dev   # API en :8080, con Socket.io
# terminal 2: VITE_NEON_AUTH_URL y VITE_GOOGLE_MAPS_API_KEY exportadas
pnpm --filter @workspace/conciergo run dev    # Vite en :5173
```

Vite redirige `/api` a `API_PROXY_TARGET` (`http://127.0.0.1:8080` por defecto). `PORT` y `BASE_PATH` cambian el puerto y la ruta base de la web. En local el chat sí es en vivo.
