# Picori · Ficha y combate

El taller permite comparar seis diseños de Picori y combinar sus rasgos. Cada modelo tiene una ficha detallada, un retrato junto a las barras de vida y energía y una versión simplificada para el combate.

![Los seis diseños de Picori en el dojo](./dojo.webp)

## Abrir el taller

Conserva la carpeta `docs/picori` completa y abre [index.html](./index.html) en un navegador. Funciona sin conexión y sin instalar dependencias. GitHub muestra el código del archivo HTML. Para usar los controles, ábrelo desde una copia local.

1. Elige **Rapaz**, **Acechador**, **Teroz**, **Guerrero**, **Elemental** o **Guardián**.
2. Cambia los ojos, la cresta, el pico o la cola. Hay seis opciones por rasgo y 1.296 combinaciones de formas.
3. Elige la paleta **Picori** o **DinoLegado** y pulsa una muestra. Las plumas de la cabeza, el cuerpo, las alas, la cresta y la cola cambian a la vez. Cada pico conserva su tono marfil y sus sombras. El color de los ojos depende de la variante de ojos seleccionada.
4. Usa **Ver los seis** para comparar los diseños con el mismo plumaje. En **Combate** puedes cambiar de escenario, ver el ataque a cámara lenta y ajustar los PV máximos para comparar tamaños.
5. Ajusta **PV actuales** debajo de la ficha. Puedes mover el control hasta 0 PV o saltar a vida completa, media vida o estado crítico (9 PV). Este control solo cambia la ficha.
6. Pulsa **Guardar PNG** para exportar la ficha. El nombre del archivo incluye los cuatro números de la selección, los PV actuales y, si cambiaste el dorado original, el color elegido.

## Vuelo

**Aire · Nivel 1 · Activa · 20 de energía · 30 % de probabilidad base**

Abre el [taller de Vuelo](./index.html#vuelo) o selecciona **Vuelo · Aire**. El Picori del ejemplo tiene una subida de Aire pendiente. Pulsa **Aprender Vuelo** para usarla. El Picori gana un punto de Aire y aprende la competencia una sola vez. Conserva Plumaje Ligero.

La [regla de aprendizaje](./vuelo.js) sigue el modelo de Vuelo del Teroz (`Skill.ENVOL`, 51105). Está disponible en el árbol normal de Aire sin competencias previas. El Picori nace sin Vuelo. La opción desaparece como elección al aprenderla y cambiar el aspecto del Picori conserva el aprendizaje durante la sesión.

La demostración usa una tirada favorable para mostrar el efecto. El Picori hace un asalto a ras del suelo y, si sobrevive, levanta el vuelo al regresar. Repetir la escena conserva el mismo gasto de energía, de 100 a 80, y no consume otra subida. **Vuelo libre** reproduce el aleteo por separado.

![Picori durante el asalto de Vuelo en el dojo](./vuelo.png)

## Plumaje Ligero

**Vacío · Pasiva innata del Picori · Sin coste de energía**

El Picori recupera un **15 % más de energía entre turnos**. El bono es personal y conserva tanto la iniciativa como la capacidad de la barra.

Selecciona **Plumaje Ligero** en el visor para comparar la recuperación durante cuatro intervalos iguales. El Picori empieza con 8 de energía sobre 100. En cada intervalo recupera 23 puntos con la pasiva y 20 sin ella. Al final alcanza 100 puntos con la pasiva y 88 sin ella.

![Barra de energía del Picori con y sin Plumaje Ligero después de cuatro recargas](./plumaje-ligero.png)

La [simulación](./ligero.js) multiplica la tasa de recuperación por 1,15 antes del redondeo de cada intervalo y respeta la energía máxima. Si el mismo Dino actúa dos veces seguidas, se mantiene la excepción del [motor de combate](../../app/server/src/utils/fight/fightMethods.ts). La prueba `node docs/picori/comprobar-inti.cjs` comprueba ambas habilidades del taller.

## Inti, el fénix solar

[Ver la invocación y los cuatro golpes en MP4](./Inti.mp4) · [Descargar el dibujo con fondo transparente](./assets/Inti.png)

El Picori necesita **Combustión** (Fuego) y **Zancadilla** (Rayo) para aprender Inti en el árbol normal. También debe haber aprendido **Invocador** del PNJ de su raza. Las tres competencias deben pertenecer al mismo Picori. El orden en que las aprenda es indiferente.

En **Requisitos de Inti**, las casillas simulan las competencias que ya tiene el Picori de prueba. Al inicio están marcadas las tres para mostrar una invocación aprendida. Desmarca una y verás qué le falta. Puedes volver a marcarla para recuperar la demostración. El taller no asigna un PNJ nuevo ni modifica las partidas.

Pulsa **Invocar a Inti** o elige **Invocación de Inti** en el selector. Puedes cambiar de modelo, usar la cámara lenta y mover la barra de tiempo. El disco solar aparece detrás de la cresta y el medallón con rostro descansa sobre el pecho.

Al terminar la invocación, un sol identifica a cada aliado. Todo el equipo, incluido el Picori, recibe **+10 % a la estadística de multigolpe** durante el resto del combate. Si otro Picori aliado invoca a Inti, el bono sigue siendo del 10 %. Cada bando tiene su propio bono y cada combate comienza sin él.

El taller multiplica la estadística por 1,10 y aplica el cálculo de probabilidad del juego. Por ejemplo, una estadística de 1,20 pasa a 1,32 y la probabilidad de encadenar otro golpe pasa del 20 % al 32 %, con un máximo del 90 %. El vídeo ilustra una cadena de cuatro golpes con tiradas fijas. La cantidad de golpes depende de las tiradas. Inti por sí mismo no inflige daño.

La prueba [comprobar-inti.cjs](./comprobar-inti.cjs) usa Playwright con Chromium. Desde la raíz del repositorio, con las dependencias de desarrollo instaladas, ejecuta `node docs/picori/comprobar-inti.cjs`. Para usar Edge, asigna `msedge` a la variable de entorno `PICORI_BROWSER`.

## Heridas en la ficha

![La misma postura del Picori con 230, 115 y 9 PV de un máximo de 230](./estados-ficha.png)

Al llegar a la mitad de la vida máxima aparecen rasguños. De 0 a 9 PV se ven las heridas del estado crítico, con sangre y un moretón en la mejilla. Los tres estados comparten el mismo dibujo, postura y movimiento, incluso a 0 PV. Solo cambian las marcas sobre las plumas y el indicador de vida. Al recuperar vida, las marcas desaparecen según los mismos límites.

La barra de PV conserva el aviso rojo del juego al llegar al 10 % de la vida máxima. Por ejemplo, con un máximo de 230 PV la barra avisa desde 23 PV y los moretones aparecen desde 9 PV.

## Animaciones de combate

Al atacar, la cenefa original del juego entra desde la izquierda y se extiende hasta el final del nombre del movimiento. El Picori aparece de cuerpo entero con los rasgos y el plumaje elegidos. Inti y el multigolpe tienen anuncios separados. Los cuatro impactos del multigolpe comparten un único anuncio.

El vídeo usa la acción `Announce` del motor. El visor reproduce sus capas y tiempos en Canvas para que puedas adelantar o retroceder la animación. Los rótulos se generaron con `AnnounceText` a triple resolución y se guardan en `assets/recursos.js` y `assets/rotulo-vuelo.js` con su ancho original.

![Picori anunciando Golpe fuerte en el dojo](./anuncio.png)

Elige **Secuencia completa** para ver las 20 acciones en 43,2 segundos, o selecciona una acción para estudiarla en bucle. La muerte termina en una postura fija. Pulsa **Repetir** para volver al principio. La barra de tiempo permite revisar el instante del contacto, el retroceso o el aterrizaje. Cada acción simula un ejemplo independiente de daño y de PV.

En **Ataque**, **Golpe fuerte** y **Picotazo**, el Picori corre a ras del suelo hasta el rival y regresa por la misma línea. Las alas y la cola acompañan el impulso. En el picotazo baja la cabeza al golpear. El salto, el vuelo y las esquivas conservan sus propias trayectorias.

El contorno de combate se ajusta con la escala de los PV. Los ojos, el retrato lateral y la ficha conservan sus trazos originales. En el vídeo y el taller, la sombra usa un ancho base de 27, próximo al de Pigmou (26,46), y una opacidad del 45 %. Al volar se reduce con la altura.

![Comparación del contorno y la sombra del Picori con Pigmou y Rokky a 150 PV](./contorno.png)

| Grupo         | Acciones                                                               |
| ------------- | ---------------------------------------------------------------------- |
| Movimiento    | En espera, avance, carrera, salto, vuelo, descenso, caída y aterrizaje |
| Ataque físico | Ataque, golpe fuerte y picotazo                                        |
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
- [inti.js](./inti.js) comprueba las competencias del Picori, calcula el bono por equipo y anima la invocación, la carrera y el multigolpe.
- [plumajes.js](./plumajes.js) define los ocho tonos de referencia de cada paleta y calcula los matices intermedios de las plumas.
- [index.html](./index.html) contiene la interfaz y sus estilos.
- `assets/recursos.js` reúne los fondos, las barras y los fotogramas de los Dinos de referencia para poder abrir el taller localmente y exportar la ficha desde Canvas. Proceden de los recursos del cliente de DinoLegado y de `@eternaltwin/dinorpg_animations` 1.0.10. Consulta los [créditos del proyecto](../../NOTICE.md).

La simulación es una vista previa visual. La especie, los PV y el daño de ejemplo quedan fuera del juego activo.
