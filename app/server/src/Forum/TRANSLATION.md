# Traducción del foro

La ficha de cada mensaje permite alternar entre el original y el idioma seleccionado en el juego. No se modifican las citas al responder, el índice, los títulos, las encuestas ni la edición del original. Los mensajes eliminados quedan fuera. Se conservan el formato, los iconos, el código y los enlaces con su etiqueta original.

## Preparación antes de activar la web

1. En un entorno aislado en el mismo host de la API, instala [LibreTranslate](https://docs.libretranslate.com/guides/installation/) y arranca el servicio local con los cuatro idiomas. Reserva el puerto para el traductor. Para otro puerto ajusta también FORUM_TRANSLATOR_PORT en la API.

   ```sh
   libretranslate --host 127.0.0.1 --port 5000 --load-only en,es,fr,de
   ```

   Deja que se descarguen los modelos antes de atender peticiones. Mantén el servicio fuera del proxy público, con límites de CPU y memoria. Solo recibe los fragmentos de texto a traducir, sin cookies ni identificadores de cuenta.

2. Ejecuta la migración 20261231220000_forum_translation con el procedimiento habitual. Comprueba los permisos de la cuenta de la API para leer y escribir la caché y para invalidarla con el disparador al editar o borrar.
3. Desde app/server ejecuta `pnpm exec tsx test/smoke/forumTranslation.ts` con el traductor en marcha. Comprueba la calidad de las doce combinaciones con ejemplos de prueba. Los tests unitarios y de integración usan respuestas simuladas.
4. Actualiza la API y permite en el proxy POST /api/forum/topics/{topicId}/messages/{messageId}/translate con dos identificadores numéricos. El cuerpo admite lang en minúsculas y el indicador opcional poll. Si tarda más de 3,5 segundos devuelve 202 y el cliente consulta el resultado en segundo plano sin bloquear la lectura. Cada trabajo tiene un límite de cinco minutos. No almacenes respuestas en el proxy. Publica el cliente tras comprobar la ruta.
5. Prueba la primera publicación y una respuesta desde dos sesiones. Al volver a traducir el mismo mensaje e idioma se reutiliza la traducción de PostgreSQL. Edita el original y verifica que se traduce la nueva versión.

Si falla el servicio, las traducciones guardadas siguen disponibles y el cliente conserva el original en los demás casos. Para volver atrás, restaura el cliente y la API anteriores. La tabla adicional puede permanecer sin uso.
