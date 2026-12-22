---
title: Testing · unitarios
---

# Testing · unitarios

Casi todo se prueba a través de la API (ver [integración](./14-testing-integration.md)). La única función con un test propio es `nextDemoDate()`, que decide cuándo un bolo de demostración salta a su siguiente fecha: justo al empezar, ni un milisegundo antes.

Estas piezas tampoco necesitan base de datos ni red, y aún no tienen un test propio.

## El perfil que sale de un token

`profileFromPayload()` (`artifacts/api-server/src/lib/neonAuth.ts`) decide el nombre y el avatar de una cuenta nueva. Es una función pura sobre el payload del JWT:

```ts
const name = nameFromClaim || (email ? email.split("@")[0] : "") || "Usuario";
const avatarUrl =
  typeof payload.image === "string"
    ? payload.image
    : typeof payload.picture === "string"
      ? payload.picture
      : null;
```

Casos que valdría la pena fijar: nombre con espacios alrededor, sin nombre pero con email, sin nada (`"Usuario"`), y `image` frente a `picture`.

## La cabecera `Authorization`

`readBearerToken()` devuelve el token o `null`. Casos: sin cabecera, otro esquema (`Basic …`), `Bearer` sin token y un token con espacios.

## La regla de las conexiones

Al apuntarse, cada pareja se guarda con el id menor primero para que la restricción única la reconozca venga de quien venga:

```ts
const u1 = Math.min(user.id, attendee.userId);
const u2 = Math.max(user.id, attendee.userId);
```

Vive dentro de la ruta y se prueba desde fuera: tres personas se apuntan empezando por la de id más alto, y las parejas salen ordenadas y sin duplicados.

## En el front

- `getAccessToken()` y `extractJwt()` (`src/lib/auth.ts`): qué fuente gana cuando hay varias, y que un valor que no es un JWT no se envía.
- La política de reintentos del `QueryClient`: tres veces un 401, ninguna un 404.

## Con qué

Vitest, en `artifacts/api-server/vitest.config.ts`. Los tests están en `artifacts/api-server/src/test/`.
