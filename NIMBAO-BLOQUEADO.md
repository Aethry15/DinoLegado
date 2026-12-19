# 🔒 Nimbao está bloqueado

La búsqueda de Nimbao (la 1.ª parte, nimba2 y las 11 infiltraciones) está **terminada y probada**.
Para que ningún cambio futuro la rompa sin querer, sus archivos y sus textos están bajo un candado.

## Qué está protegido

- Historia y diálogos: `nimbao.dialog.ts`, `nimba2.dialog.ts`, `venerable.dialog.ts`, `nimbaoScenario.ts`.
- Infiltraciones: `packages/core/src/models/sneak/`, `app/server/src/Sneak/`, `SneakPage.vue`, `sneak.service.ts` del cliente.
- Imágenes: `public/img/sneak/`, Grizorg y Morg en `public/img/pnj/`, mapas `zone_nimbao*`.
- Las pruebas de Nimbao (Morg, Grizorg, infiltraciones, monstruos salvajes).
- Los textos `npc.nimbao`, `npc.venerable`, `sneak`, `scenarios.nimbao` y `scenarios.nimba2` en ES, FR, EN y DE.
- El propio candado: `scripts/nimbao-bloqueo.mjs`, `.husky/pre-commit`, su prueba y este archivo.

La lista exacta está en `scripts/nimbao-bloqueo.mjs` (`PROTEGIDOS` y `TEXTOS`), y las huellas SHA-256 en `nimbao.bloqueo.json`.

## Qué pasa si se toca

- **Al hacer commit** (gancho de husky): si el commit cambia algo de Nimbao, se detiene y muestra qué archivos cambiaron.
- **Al pasar las pruebas** (`pnpm test:unit`): la prueba `packages/core/test/unit/nimbaoBloqueo.test.ts` falla.

Los cambios de formato no cuentan: los finales de línea (Windows/Linux) se ignoran, y en los idiomas solo se compara el texto, no la sangría ni el orden del archivo.

## Cómo cambiar Nimbao a propósito

```sh
node scripts/nimbao-bloqueo.mjs desbloquear
```

1. Muestra la lista de cambios.
2. **1.ª confirmación:** hay que escribir `SI`.
3. **2.ª confirmación:** hay que escribir `NIMBAO`.
4. Pide el motivo (obligatorio) y lo guarda, con la fecha y el autor, en el historial de `nimbao.bloqueo.json`.

Después se añade `nimbao.bloqueo.json` al mismo commit. El desbloqueo solo funciona en una terminal manejada por una persona: no acepta respuestas automáticas.

**No edites `nimbao.bloqueo.json` a mano.**

## Lo que el candado no cubre

Nimbao también usa código compartido (el motor de combate, el servicio de diálogos, los lugares del mapa, la lista de monstruos). Esos archivos no se bloquean porque los usa todo el juego. Para eso están las pruebas de Nimbao, que sí están bloqueadas: si un cambio en el código compartido rompe a Morg, a Grizorg o las infiltraciones, esas pruebas fallan.
