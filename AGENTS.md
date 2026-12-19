# Instrucciones para asistentes de IA

## 🔒 Nimbao está bloqueado

La búsqueda de Nimbao está terminada y probada. Antes de modificar cualquier archivo o texto de Nimbao
(lista completa en `NIMBAO-BLOQUEADO.md`):

1. Avisa a la persona de que el cambio toca Nimbao, y di qué archivos y por qué.
2. Pide confirmación **dos veces**, en dos mensajes separados. Sin las dos, no lo cambies.
3. No ejecutes `node scripts/nimbao-bloqueo.mjs desbloquear` en su lugar ni edites `nimbao.bloqueo.json`:
   el desbloqueo lo hace la persona en su terminal.
4. No uses `git commit --no-verify` para saltarte el bloqueo.

Si un cambio en el código compartido (combate, diálogos, mapa) hace fallar una prueba de Nimbao,
arregla tu cambio, no la prueba.
