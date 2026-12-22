---
title: Testing · visión
---

# Testing · visión

La API tiene **46 tests automatizados** que corren en cada push, junto al typecheck y al build. Hacen peticiones HTTP a la app Express de verdad, con tokens firmados y un Postgres en memoria. La web no tiene tests: la cubren el typecheck y un recorrido a mano.

Estado a 22 de diciembre de 2026:

| Capa                                                 | Herramienta                      | Qué comprueba                                               | Estado          |
| ---------------------------------------------------- | -------------------------------- | ----------------------------------------------------------- | --------------- |
| [Unitarios](./13-testing-unit.md)                    | Vitest                           | La fecha de los bolos de demostración                       | Pasan           |
| [API, tipos y contrato](./14-testing-integration.md) | Vitest, Supertest, PGlite, `tsc` | Conexiones, acceso, cartel y chat; que los paquetes encajan | Pasan           |
| [Flujos completos](./15-testing-e2e.md)              | A mano, en el navegador          | Cartel, mapa, apuntarse, conexiones y chat                  | Sin automatizar |
| [CI](./16-testing-ci.md)                             | GitHub Actions                   | Typecheck, tests y build en cada push                       | Activo          |

## Comandos

```bash
pnpm install
pnpm test                                        # los tests de la API
pnpm run typecheck                               # tsc de librerías, apps y scripts
pnpm --filter @workspace/api-spec run codegen    # regenera desde openapi.yaml y compila las librerías
```

Los tests no necesitan `DATABASE_URL`, cuentas ni red.

## Lo que falta

1. **Un flujo completo** con Playwright: dos cuentas de prueba que se apuntan al mismo bolo y se escriben.
2. **La web:** `getAccessToken()` y la política de reintentos del `QueryClient`.
