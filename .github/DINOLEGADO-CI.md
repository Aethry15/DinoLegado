# Compilación de DinoLegado

El flujo Dinolegado · Node 22 valida los PR dirigidos a `produccion/2026-12-12-historial` y los cambios incorporados en esa rama. Utiliza Linux estándar de GitHub en el repositorio público, Node 22, pnpm según package.json y PostgreSQL 16 desechable. Cada prueba de integración se ejecuta contra dinorpg_test. Las cinco comprobaciones son independientes.

## Producción requiere autorización manual

El flujo solo lee el repositorio. No tiene conexión ni claves del servidor oficial. No ejecuta migraciones de producción, no publica versiones y no reinicia servicios. No aprobar una publicación con pruebas fallidas o pendientes.

Las ejecuciones normales descartan el paquete al finalizar. Para obtener un candidato después de validar los cinco resultados:

1. Comprobar que el commit coincide con la revisión deseada y que contiene todos los cambios ya activos en el servidor. Comparar también archivos locales de producción y las opciones de compilación. Si hay diferencias pendientes, detener la publicación.
2. Verificar cuota gratuita de almacenamiento y bloqueo de gastos adicionales. Si no se puede confirmar, mantener deshabilitada la conservación del paquete.
3. Establecer temporalmente la variable de repositorio `DINOLEGADO_PACKAGE_SHA` al SHA completo de esa revisión. Volver a ejecutar solo el trabajo de compilación de su evento push en la rama de producción. Retirar la variable al terminar. El archivo dura un día y es descargable por quienes pueden leer el repositorio.
4. Verificar la revisión, la versión de Node y los hashes del resumen de GitHub contra el contenido descargado. El candidato incluye los directorios dist y el cliente Prisma. Las dependencias de ejecución, las migraciones y la configuración privada se gestionan por separado.
5. Obtener autorización explícita para instalar esa revisión. Validar compatibilidad en un entorno aislado y utilizar el procedimiento oficial de activación y reversión. No sustituir la instalación completa por el contenido del archivo.
