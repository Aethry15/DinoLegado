# Instrucciones para asistentes de IA

## 🔒 Nimbao y Caushemesh están bloqueados

Las búsquedas de Nimbao y de Caushemesh están terminadas y probadas. Antes de modificar cualquier archivo o
texto de una de ellas (lista completa en `BUSQUEDAS-BLOQUEADAS.md`):

1. Avisa a la persona de que el cambio toca esa búsqueda, y di qué archivos y por qué.
2. Pide confirmación **dos veces**, en dos mensajes separados. Sin las dos, no lo cambies.
3. No ejecutes `node scripts/bloqueo-busquedas.mjs desbloquear` en su lugar ni edites `nimbao.bloqueo.json`
   o `caush.bloqueo.json`: el desbloqueo lo hace la persona en su terminal.
4. No uses `git commit --no-verify` para saltarte el bloqueo.

Si un cambio en el código compartido (combate, diálogos, mapa) hace fallar una prueba de Nimbao o de
Caushemesh, arregla tu cambio, no la prueba.
