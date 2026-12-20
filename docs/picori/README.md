# Picori · Ficha y combate

El taller permite comparar seis diseños de Picori y combinar sus rasgos. Cada modelo tiene una ficha detallada, un retrato junto a las barras de vida y energía y una versión simplificada para el combate.

![Los seis diseños de Picori en el dojo](./dojo.webp)

## Abrir el taller

Conserva la carpeta `docs/picori` completa y abre [index.html](./index.html) en un navegador. Funciona sin conexión y sin instalar dependencias. GitHub muestra el código del archivo HTML. Para usar los controles, ábrelo desde una copia local.

1. Elige **Rapaz**, **Acechador**, **Teroz**, **Guerrero**, **Elemental** o **Guardián**.
2. Cambia los ojos, la cresta, el pico o la cola. Hay seis opciones por rasgo y 1.296 combinaciones de formas.
3. Elige la paleta **Picori** o **DinoLegado** y pulsa una muestra. Las plumas de la cabeza, el cuerpo, las alas, la cresta y la cola cambian a la vez. Cada pico conserva su tono marfil y sus sombras. El color de los ojos depende de la variante de ojos seleccionada.
4. Usa **Ver los seis** para comparar los diseños con el mismo plumaje. En **Combate** puedes cambiar de escenario, ver el ataque a cámara lenta y ajustar los PV máximos para comparar tamaños.
5. Pulsa **Guardar PNG** para exportar la ficha. El nombre del archivo incluye los cuatro números de la selección y, si cambiaste el dorado original, el color elegido.

## Animaciones de combate

Elige **Secuencia completa** para ver las 20 acciones en 43,2 segundos, o selecciona una acción para estudiarla en bucle. La muerte termina en una postura fija. Pulsa **Repetir** para volver al principio. La barra de tiempo permite revisar el instante del contacto, el retroceso o el aterrizaje. Cada acción simula un ejemplo independiente de daño y de PV.

| Grupo         | Acciones                                                               |
| ------------- | ---------------------------------------------------------------------- |
| Movimiento    | En espera, avance, carrera, salto, vuelo, descenso, caída y aterrizaje |
| Ataque físico | Ataque, golpe fuerte y ataque en picado                                |
| Reacción      | Recibir daño, defensa, esquiva y esquiva especial                      |
| Magia         | Concentración y lanzamiento                                            |
| Estados       | Sueño, enfermedad y muerte                                             |

![Seis ejemplos de movimiento en el dojo](./combate.webp)

## Colores del plumaje

El selector recuerda la última muestra de cada paleta. Pausa una acción y alterna entre las dos paletas para comparar el mismo fotograma. Las 12 propuestas del Picori y los 13 colores base del juego permiten 32.400 combinaciones con los rasgos disponibles.

La paleta **DinoLegado** usa los 13 valores de `ADino.DEFAULT_COLORS` de `@eternaltwin/dinorpg_animations` 1.0.10, también presentes en la paleta básica del Teroz. El código hexadecimal corresponde al tono base de la cabeza en combate. Los nombres, las sombras y los brillos se adaptaron al Picori. Otras especies pueden tener colores propios.

![Comparación de las dos paletas sobre el modelo Rapaz](./comparacion-paletas.png)

La lámina de las 12 propuestas muestra los matices del contorno más oscuro al brillo más claro.

![Los doce plumajes del Picori con el mismo pico y los mismos ojos](./colores.png)

## Lámina de referencia

![Ficha y vista de combate de cada uno de los seis modelos](./fichas-y-combate.png)

## Archivos editables

- [picori.js](./picori.js) contiene los trazos y la animación. `detailedPicori` dibuja la ficha y el retrato. `picori` dibuja el modelo de combate. Ambos usan la misma selección de rasgos.
- [animaciones.js](./animaciones.js) define los tiempos y las posturas de cada acción. `actionPose` calcula el movimiento según el tiempo, los PV máximos y la forma del pico.
- [efectos.js](./efectos.js) dibuja los proyectiles, las plumas, el polvo y los indicadores de estado.
- [plumajes.js](./plumajes.js) define los ocho tonos de referencia de cada paleta y calcula los matices intermedios de las plumas.
- [index.html](./index.html) contiene la interfaz y sus estilos.
- `assets/recursos.js` reúne los fondos, las barras y los fotogramas de los Dinos de referencia para poder abrir el taller localmente y exportar la ficha desde Canvas. Proceden de los recursos del cliente de DinoLegado y de `@eternaltwin/dinorpg_animations` 1.0.10. Consulta los [créditos del proyecto](../../NOTICE.md).

La simulación es una vista previa visual. La especie, los PV y el daño de ejemplo quedan fuera del juego activo.
