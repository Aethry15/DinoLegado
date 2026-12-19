# 🔒 Búsquedas bloqueadas: Nimbao y Caushemesh

Estas búsquedas están **terminadas y probadas**. Para que ningún cambio futuro las rompa sin querer,
sus archivos y sus textos están bajo un candado. Cada búsqueda tiene el suyo.

| Búsqueda   | Archivo de bloqueo    | Para desbloquear                                        |
| ---------- | --------------------- | ------------------------------------------------------- |
| Nimbao     | `nimbao.bloqueo.json` | `node scripts/bloqueo-busquedas.mjs desbloquear nimbao` |
| Caushemesh | `caush.bloqueo.json`  | `node scripts/bloqueo-busquedas.mjs desbloquear caush`  |

## Qué está protegido

**Nimbao** (1.ª parte, nimba2 y las 11 infiltraciones):

- Historia y diálogos: `nimbao.dialog.ts`, `nimba2.dialog.ts`, `venerable.dialog.ts`, `nimbaoScenario.ts`.
- Infiltraciones: `packages/core/src/models/sneak/`, `app/server/src/Sneak/`, `SneakPage.vue`, `sneak.service.ts` del cliente.
- Imágenes: `public/img/sneak/`, Grizorg y Morg en `public/img/pnj/`, mapas `zone_nimbao*`.
- Sus pruebas (Morg, Grizorg, infiltraciones, monstruos salvajes).
- Textos `npc.nimbao`, `npc.venerable`, `sneak`, `scenarios.nimbao` y `scenarios.nimba2`.

**Caushemesh** (pasos 0–44, las amazonas, el Coloso y la Roca):

- Historia y misiones: `caush.dialog.ts`, `amazon.missions.ts`, `caushScenario.ts`, `caushColossus.ts`, `caushRock.ts`.
- Servidor: `caushUnion.controller.ts`, `caushColossus.service.ts`.
- Retratos originales (`agathe`, `belius`, `boulo`, `cassandre`, `chrysanthe`, `lechton`, `mandragore`, `oldbot`, `sofia`, `taurus`).
- Imágenes de sus lugares, del mapa, de logros, recompensas y objetos.
- Sus pruebas (Belius, Coloso, recolección, la niebla del Rey, Mandrágora, la Roca y la puerta).
- Textos `npc.caush`, `npc.amazon`, `missions.amazon`, `scenarios.caush`, los nombres y descripciones de sus lugares,
  recompensas y monstruos, y sus avisos.

**En las dos:** el propio candado (`scripts/bloqueo-busquedas.mjs`, `.husky/pre-commit`, su prueba y este archivo).

Los textos se protegen en ES, FR, EN y DE. La lista exacta está en `scripts/bloqueo-busquedas.mjs` (`BUSQUEDAS`),
y las huellas SHA-256 en cada archivo de bloqueo.

## Qué pasa si se toca

- **Al hacer commit** (gancho de husky): si el commit cambia algo de una búsqueda, se detiene y muestra qué cambió.
- **Al pasar las pruebas** (`pnpm test:unit`): falla `packages/core/test/unit/busquedasBloqueadas.test.ts`.

Los cambios de formato no cuentan: los finales de línea (Windows/Linux) se ignoran, y en los idiomas solo se
compara el texto, no la sangría ni el orden del archivo.

## Cómo cambiar una búsqueda a propósito

```sh
node scripts/bloqueo-busquedas.mjs desbloquear nimbao   # o: caush
```

1. Muestra la lista de cambios.
2. **1.ª confirmación:** hay que escribir `SI`.
3. **2.ª confirmación:** hay que escribir el nombre de la búsqueda (`NIMBAO` o `CAUSHEMESH`).
4. Pide el motivo (obligatorio) y lo guarda, con la fecha y el autor, en el historial del archivo de bloqueo.

Después se añade el archivo de bloqueo al mismo commit. El desbloqueo solo funciona en una terminal manejada
por una persona: no acepta respuestas automáticas.

Si se cambia el propio candado, hay que desbloquear **las dos** búsquedas.

**No edites los archivos de bloqueo a mano.**

## Lo que el candado no cubre

Las búsquedas también usan código compartido (el motor de combate, el servicio de diálogos, los lugares del
mapa, la lista de monstruos). Esos archivos no se bloquean porque los usa todo el juego. Para eso están las
pruebas de cada búsqueda, que sí están bloqueadas: si un cambio en el código compartido rompe algo de Nimbao o
de Caushemesh, esas pruebas fallan.
