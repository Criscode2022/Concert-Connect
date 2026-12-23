---
title: Arquitectura
---

# Arquitectura

## Vista general

```
Navegador · SPA React (Vite)
  │  sesión de Neon Auth (cookie) ──► Neon Auth: login, Google, JWT
  │  hooks de Orval + Bearer JWT
  ▼
conciergo.cristiancode.dev (Cloudflare ──► proceso Node en el Mac del autor)
  ├─ estáticos: artifacts/conciergo/dist/public (STATIC_DIR)
  └─ /api/* ──► servidor Express + Socket.io (dist/index.mjs)
                    │  requireAuth / optionalAuth: JWT verificado con el JWKS
                    ▼
               Neon Postgres (Drizzle + pg)
               users · events · event_attendees · matches · messages
```

El mapa carga la Google Maps JavaScript API directamente desde el navegador.

## Cómo viaja una petición

1. **Hook generado.** Una página llama a un hook de `@workspace/api-client-react`, por ejemplo `useAttendEvent()`. Orval lo genera desde `openapi.yaml`.
2. **Token.** El `customFetch` del paquete pide el token a `getAccessToken()` (registrado con `setAuthTokenGetter`) y añade `Authorization: Bearer <jwt>`. Sin sesión, la petición sale sin cabecera.
3. **Servidor.** Un único proceso Node (`dist/index.mjs`) atiende `/api/*` con la app Express; el resto de rutas devuelve la web, y las que no son ficheros, `index.html`.
4. **Middleware.** `requireAuth` verifica el JWT y responde 401 si falta o no vale; `optionalAuth` deja pasar a los invitados. Los dos crean el usuario en la tabla `users` la primera vez que lo ven (ver [Autenticación](./06-auth.md)).
5. **Ruta.** La ruta consulta Drizzle y da forma a la respuesta con funciones como `eventToJson` o `userToJson`: fechas en ISO, nulos explícitos y campos calculados (`attendeesCount`, `isAttending`, `unreadCount`).
6. **Caché.** TanStack Query guarda la respuesta. Tras apuntarse o borrarse, `invalidateAfterAttendance()` invalida eventos y conexiones para que la siguiente pantalla no enseñe datos viejos.

## Dos formas de arrancar la API

`artifacts/api-server/build.mjs` compila con esbuild dos entradas:

| Fichero          | Qué es                                       | Dónde se usa                                            |
| ---------------- | -------------------------------------------- | ------------------------------------------------------- |
| `dist/app.mjs`   | Solo la app Express, sin `listen`            | La antigua función de Vercel (`api/index.js`)           |
| `dist/index.mjs` | Servidor HTTP en `PORT` (8080) con Socket.io | En local y en producción; con `STATIC_DIR` sirve la web |

Separar la app del servidor permitía meter Express en una función de Vercel, sin chat en vivo. Desde el 9 de diciembre de 2026 producción corre el servidor completo, así que Socket.io está en marcha.

## Cómo llega un mensaje

1. El cliente envía `POST /api/matches/:matchId/messages`.
2. La API comprueba que la persona pertenece a la conexión, guarda el mensaje y llama a `broadcastMessage()`.
3. **En local**, Socket.io emite `new_message` a la sala `chat:<matchId>` y el otro navegador lo añade a la caché al instante.
4. **En producción** funciona igual desde el 23 de diciembre de 2026: la dirección pública acepta la conexión WebSocket en `/api/socket.io` y rechaza un token ausente o no válido. El chat entre dos personas con sesión se comprobó en una copia local detrás del mismo código de proxy, no con cuentas en el sitio público. Un reinicio del servidor corta la conexión y el cliente se vuelve a conectar solo. Si el evento no llega, el otro lado ve el mensaje cuando su caché se refresca: al volver a la pestaña, al reconectar o al abrir el chat. La lista de conexiones se vuelve a pedir cada 20 segundos.

## Estado en el cliente

- **Sesión:** la gestiona el cliente de Neon Auth (`authClient.useSession()`).
- **Datos:** todo pasa por TanStack Query. Por defecto, los datos valen 15 segundos, se refrescan al volver a la ventana y al reconectar, un 401 se reintenta hasta tres veces (el token puede estar llegando) y el resto de errores 4xx no se reintenta.
- **Cambio de cuenta:** `AuthQueryClientCacheInvalidator` vacía la caché cuando una sesión abierta se cierra o cambia de usuario, para que nadie vea las conexiones de la cuenta anterior.

## Base de datos

`lib/db` exporta `db` como un `Proxy`: el pool de `pg` (máximo 5 conexiones) se crea en la primera consulta. Así importar el paquete no exige `DATABASE_URL`, y una petición que solo pide `/api/healthz` no abre conexiones.

## Carga del front

Cada página es un `lazy()` con su `Suspense`, y Vite separa en trozos propios React, TanStack Query y Framer Motion. La primera visita a la landing no descarga el mapa, el chat ni el formulario.
