---
title: Testing · CI
---

# Testing · CI

`.github/workflows/ci.yml` corre en cada push y en cada pull request, en este orden:

1. `pnpm install --frozen-lockfile`
2. `pnpm run typecheck`
3. `pnpm test`
4. `pnpm -r --if-present run build`

No usa secretos: los tests traen su propio Postgres y su propia clave para firmar tokens. `pnpm/action-setup` toma la versión de pnpm de `packageManager`.

El otro workflow, `portfolio-docs.yml`, pide al portfolio que se reconstruya cuando cambia `docs/`.

## Lo que hace de puerta

El hosting compila cada push a `main` por su cuenta, a la vez que el CI. Su build pasa el typecheck, así que un error de tipos o de compilación deja producción en la versión anterior. Un test que falla se ve en GitHub, pero no para el deploy.

## Después

Los flujos completos necesitarían una rama de Neon por ejecución y cuentas de prueba de Neon Auth guardadas como secretos.
