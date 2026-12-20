# Picori · Ficha y combate

El taller permite comparar seis diseños de Picori y combinar sus rasgos. Cada modelo tiene una ficha detallada, un retrato junto a las barras de vida y energía y una versión simplificada para el combate.

![Los seis diseños de Picori en el dojo](./dojo.webp)

## Abrir el taller

Conserva la carpeta `docs/picori` completa y abre [index.html](./index.html) en un navegador. Funciona sin conexión y sin instalar dependencias. GitHub muestra el código del archivo HTML. Para usar los controles, ábrelo desde una copia local.

1. Elige **Rapaz**, **Acechador**, **Teroz**, **Guerrero**, **Elemental** o **Guardián**.
2. Cambia los ojos, la cresta, el pico o la cola. Hay seis opciones por rasgo y 1.296 combinaciones de formas.
3. Elige uno de los 12 colores de **Plumaje**. Las plumas de la cabeza, el cuerpo, las alas, la cresta y la cola cambian a la vez. Cada pico conserva su tono marfil y sus sombras. El color de los ojos depende de la variante de ojos seleccionada.
4. Usa **Ver los seis** para comparar los diseños con el mismo plumaje. En **Combate** puedes cambiar de escenario, ver el ataque a cámara lenta y ajustar los PV máximos para comparar tamaños.
5. Pulsa **Guardar PNG** para exportar la ficha. El nombre del archivo incluye los cuatro números de la selección y, si cambiaste el dorado original, el color elegido.

## Colores del plumaje

Las 12 paletas permiten obtener 15.552 apariencias. La lámina mantiene el modelo Rapaz para comparar los colores. El código hexadecimal indica el tono base de la cabeza en combate. Las muestras van del contorno más oscuro al brillo más claro.

![Los doce plumajes del Picori con el mismo pico y los mismos ojos](./colores.png)

## Lámina de referencia

![Ficha y vista de combate de cada uno de los seis modelos](./fichas-y-combate.png)

## Archivos editables

- [picori.js](./picori.js) contiene los trazos y la animación. `detailedPicori` dibuja la ficha y el retrato. `picori` dibuja el modelo de combate. Ambos usan la misma selección de rasgos.
- [plumajes.js](./plumajes.js) define los ocho tonos de referencia de cada paleta y calcula los matices intermedios de las plumas.
- [index.html](./index.html) contiene la interfaz y sus estilos.
- `assets/recursos.js` reúne los fondos, las barras y los fotogramas de los Dinos de referencia para poder abrir el taller localmente y exportar la ficha desde Canvas. Proceden de los recursos del cliente de DinoLegado y de `@eternaltwin/dinorpg_animations` 1.0.10. Consulta los [créditos del proyecto](../../NOTICE.md).

La simulación es una vista previa visual. La especie, los PV y el daño de ejemplo quedan fuera del juego activo.
