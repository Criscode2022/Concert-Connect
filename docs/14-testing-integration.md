---
title: Testing · integración
---

# Testing · integración

Hay dos comprobaciones: los tests de la API, que hacen peticiones HTTP y ejecutan SQL, y los tipos, que dicen si contrato, código generado, API y páginas encajan.

## Los tests de la API

| Fichero            | Qué protege                                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `matching.test.ts` | Apuntarse conecta con cada persona que ya iba; repetir no duplica; borrarse quita solo tus conexiones de ese bolo                                       |
| `auth.test.ts`     | 401 sin sesión en cada ruta privada; tokens falsos, caducados o de otro emisor; solo quien crea un bolo lo borra; cada cual edita solo su perfil        |
| `feed.test.ts`     | Solo bolos por venir, el más cercano primero, 50 como máximo, filtro de género; los de demostración siguen en cartel hasta diez años después            |
| `chat.test.ts`     | Solo la pareja lee y escribe; sin mensajes vacíos; borrarse cierra el chat a los dos; Socket.io entrega el mensaje y rechaza a terceros y tokens falsos |

Nada de esto toca producción:

- **Base de datos:** PGlite, un Postgres que corre dentro del proceso. Las tablas salen de `lib/db/src/schema` y cada fichero de tests tiene la suya, vacía. Los bolos de demostración se siembran con el mismo SQL que producción.
- **Neon Auth:** un servidor local publica una clave de prueba y los tests firman sus propios JWT. La API los verifica con su código real.
- **Tiempo:** los tests del cartel adelantan el reloj para comprobar que las fechas no caducan.

## La cadena del contrato

```bash
pnpm --filter @workspace/api-spec run codegen
pnpm run typecheck
```

1. Orval lee `lib/api-spec/openapi.yaml` y regenera `lib/api-client-react/src/generated` y `lib/api-zod/src/generated`.
2. `tsc --build` compila las librerías (`db`, `api-zod`, `api-client-react`).
3. `tsc --noEmit` compila cada app (`conciergo`, `api-server`, `mockup-sandbox`) y `scripts`.

Si una página usa un campo que el contrato ya no tiene, el paso 3 falla. Si cambia una respuesta en el contrato y no se regenera, los tipos generados no coinciden con lo que usan las páginas.

## Estado a 22 de diciembre de 2026

Todos los paquetes pasan el typecheck. En octubre la web daba 8 errores (opciones de consulta sin `queryKey`, tipos de Google Maps sin instalar y una opción que el loader ya no acepta); se corrigieron el 16 de diciembre, y el build de producción también ejecuta el typecheck.

## Lo que el typecheck no ve

- **El servidor no valida lo que recibe.** Los tipos del cliente garantizan que el front envía bien los cuerpos, pero la API no los pasa por los esquemas Zod. Una petición hecha a mano con campos raros llega a Drizzle tal cual.
- **Si una consulta devuelve lo esperado.** Que una consulta de Drizzle compile no lo dice; para eso están los tests de la API.
