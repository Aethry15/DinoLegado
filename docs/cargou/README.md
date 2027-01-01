# Cargou · Ficha y combate

Abre [el visor de combate](./index.html) en un navegador con la carpeta `docs/cargou` completa. Funciona sin conexión. Desde el visor puedes abrir [la ficha y sus paletas](./ficha/index.html) y [las 13 variantes con el cuerpo en tonos pastel](./combate/Variantes.png).

El taller es una propuesta visual. Los datos de vida, experiencia y daño son ejemplos locales. La especie queda fuera del juego activo.

En combate, las 13 variantes usan una espiral más corta o placas más sencillas, una sola zona de sombra en la concha y menos trazos en ojos y dientes. La ficha grande y el retrato lateral conservan su detalle.

![Cargou antes y ahora junto a Pigmou y Sirain a 150 PV](./combate/Comparativa.png)

## Caparazón Señuelo

**Vacío · Pasiva racial del Cargou · Sin coste de energía**

El primer Dino rival que inicia un asalto dirige todos sus asaltos al Cargou mientras este siga en combate. Los demás rivales eligen su objetivo con normalidad.

![Sirain ataca al Cargou, Wanwan ataca a Rokky y Sirain vuelve a atacar al Cargou](./combate/Caparazon-Senuelo.gif)

Abre el [visor](./index.html?modo=senuelo) y elige **Caparazón Señuelo**. Cambia **Primer rival** entre Sirain y Wanwan para invertir el orden. La flecha indica quién actúa y el aro señala su objetivo. [Ver la secuencia en WebP](./combate/Caparazon-Senuelo.webp).

En el [simulador](./senuelo.js) cuenta el primer asalto efectivo en el orden de los turnos, aunque ya tuviera al Cargou como objetivo. Los clones, monstruos, invocaciones, asistencias, contraataques y ataques de área quedan fuera de la selección. La pasiva respeta los objetivos alcanzables. Si hay varios Cargou en un equipo, el primero disponible atrae al rival. Si cualquiera de los dos cae o huye, el efecto termina sin transferirse.

## Rama de Madera del Cargou

![Coraza de Musgo y Espinas tras Estado Primario, con 21 de Madera](./combate/Coraza-y-Espinas.png)

En el [visor de Madera](./index.html?modo=madera), selecciona el último nivel aprendido y ajusta los puntos de Madera. Las dos nuevas competencias son exclusivas del Cargou en su árbol normal. Cada una requiere una caída de Madera. Caparazón Señuelo sigue siendo la pasiva inicial de Vacío.

| Nivel | Competencia     | Requisito             | Efecto                                                                                                                               |
| ----- | --------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1     | Caparazón       | Rama normal de Madera | Competencia común que abre la rama.                                                                                                  |
| 2     | Coraza de Musgo | Caparazón             | Suma 15 a la defensa de Madera. Mantiene intactas la armadura, las demás defensas y la Madera del Dino.                              |
| 3     | Espinas         | Coraza de Musgo       | Cada golpe cuerpo a cuerpo que le quite PV al Cargou devuelve al atacante la mitad de la Madera del Cargou, redondeada hacia arriba. |

Con 21 de Madera, Espinas devuelve 11 puntos de daño base antes de aplicar la resiliencia del atacante. La activación es automática, incluso tras Estado Primario. El Cargou recibe el daño normal del golpe sin gastar PV ni energía adicionales. Los golpes a distancia, los de daño cero y el daño devuelto por otras espinas no activan la respuesta.

La [simulación local](./madera.js) compara dos golpes iguales sobre el Cargou, el segundo tras Estado Primario. Entre ellos, otro rival ataca a Rokky. Para aislar los efectos usa ataques de Madera de potencia 60, defensa inicial de Madera igual a los puntos del elemento más 10 y resiliencia cero. Estos valores son ejemplos del taller.

## Invocación de Babaal

[![Babaal aparece en el dojo entre burbujas blancas](./combate/Babaal.png)](./combate/Babaal.mp4)

El mismo Cargou debe conocer **Pantano** (Agua), **Primavera precoz** (Madera) e **Invocador** (PNJ de su raza) para aprender Babaal en el árbol normal. El orden es indiferente.

| Rama   | Nivel 1    | Nivel 2              | Nivel 3          |
| ------ | ---------- | -------------------- | ---------------- |
| Agua   | Percepción | Aprendiz de pescador | Pantano          |
| Madera | Caparazón  | Enredadera           | Primavera precoz |

Abre el [visor de Babaal](./index.html?modo=babaal) o selecciona **Invocación · Babaal**. Las tres casillas simulan las competencias que ya aprendió el Cargou de prueba. Desmarca una para ver qué le falta y vuelve a marcarla para reproducir la invocación. El taller permite probar las 13 variantes en el dojo o el volcán y no asigna un PNJ nuevo. [Ver el vídeo de ocho segundos con sonido (MP4)](./combate/Babaal.mp4).

Cargou llama a Babaal entre burbujas blancas. Al retirarse, Babaal **quita 10 puntos de iniciativa a cada enemigo activo** una sola vez. Si un rival lleva equipado el **Amortiguador temporal**, pierde 5 puntos. Los iconos azules indican la pérdida de iniciativa. La invocación no causa daño, no aplica ralentización y deja intactos a los aliados.

La simulación de [babaal.js](./babaal.js) usa la convención del [motor de combate](../../app/server/src/utils/fight/fightMethods.ts). Añade 100 unidades de espera al siguiente turno del objetivo (50 con el objeto) y emite un único aviso `InitDown`. Excluye a los caídos, los que han huido y los escudos de clan. Al mover el control de tiempo se vuelve a calcular el resultado desde la formación inicial.

El MP4 muestra al Cargou clásico en el motor de animación del juego. Para que los seis Dinos conserven la misma nitidez, el vídeo se renderiza a 1464 × 900 y 40 fotogramas por segundo, con las texturas y los filtros de color a triple resolución. Esta configuración solo se usa al exportar el vídeo.

## Acciones de combate

En **Ataque**, **Golpe de concha**, **Multigolpe** e **Invocación de Babaal** aparece el Cargou de cuerpo entero con la concha y el cuerpo elegidos en el visor. El retrato entra desde la izquierda y la barra ornamental se ajusta al nombre del movimiento. Los tres impactos de Multigolpe comparten un único anuncio.

![Los cuatro anuncios con el Cargou clásico y ejemplos de las otras doce variantes](./combate/Anuncios.png)

![Las seis acciones del Cargou clásico contra Sirain en el dojo](./combate/Cargou-acciones.gif)

[Secuencia completa en WebP sin pérdida](./combate/Cargou-acciones.webp) · [Descargar GIF](./combate/Cargou-acciones.gif)

## Ficha

![Ficha clásica con 150, 75 y 9 PV de un máximo de 150](./ficha/Estados.png)

El [modelo clásico](./ficha/Cargou.svg) usa una base de 190 × 165 con concha de color acero y cuerpo melocotón. **Todos (48)** permite combinar cualquiera de los 48 colores de concha con cualquiera de los 48 tonos pastel de cuerpo. Son 2.304 parejas posibles. Los filtros **General**, **Winks** y **Winks especial** conservan sus índices de origen. En **Combinaciones de ejemplo** hay 22 propuestas.

Los [colores de la ficha y de combate](./ficha/Tonos.json) se calculan a partir de una misma tabla. La ficha usa cinco tonos por color y el sprite de combate simplifica la luz, la sombra y el contorno. Las antenas siguen el color del cuerpo. Los ojos, los detalles propios de cada variante y la paleta de la concha mantienen su diseño.

![Comparación de los colores anteriores y pastel](./ficha/Comparacion.png)

[Ver doce combinaciones pastel](./ficha/Paletas.png)

- Por encima de la mitad de los PV, la ficha muestra el aspecto sano.
- Al llegar a la mitad o menos, aparecen rasguños.
- Entre 0 y 9 PV se muestra el mismo estado crítico. Se conservan los ojos, la postura y la silueta.

El taller exporta la [ficha](./ficha/Ficha.png), el retrato y la escena en PNG, además de los dibujos en SVG. El [boceto estático](./ficha/Cargou-combate.svg) del taller sirve para comparar colores. El taller muestra un fotograma del mismo dibujo que utiliza el [visor animado](./index.html).

[Modelo transparente](./ficha/Modelo.png) · [Retrato](./ficha/Retrato.png)

## Las 13 variantes

La ficha incluye las 13 variantes. Selecciona **Variante** para comparar el modelo grande con su sprite en el mismo escenario. La ficha y el retrato lateral comparten la espiral en relieve, los reflejos y las sombras de las antenas. Sobre el terreno se usa el dibujo sencillo del visor animado, con su propio contorno, sombreado y escala. La forma de la concha, la mirada y la boca corresponden a la variante elegida.

![Las 13 fichas con sus retratos y sprites de combate](./ficha/Variantes.png)

En el taller, cambiar de variante recupera sus colores predeterminados. Para deshacer una combinación manual pulsa **Colores originales**.

Al elegir **Animar con estos colores**, se abre la misma variante y la pareja seleccionada se mantiene al cambiar de variante en el visor. Pulsa **Colores de la variante** para recuperar la combinación propia de cada una. Limón y Ámbar comparten dibujo y se distinguen por sus colores.

![Los 13 sprites junto a Pigmou y Sirain a 150 PV máximos](./combate/Variantes.png)

## Combate

El Cargou elegido aparece en el centro del equipo izquierdo. **Secuencia completa** reproduce las seis acciones durante 14,8 segundos a 20 fps. También puedes seleccionar una sola, ajustar la velocidad y arrastrar el control de tiempo para revisar cada fotograma. Cambiar de variante durante una pausa permite comparar la misma pose. Si el navegador tiene activada la reducción de movimiento, pulsa **Reproducir** para comenzar.

- **Ataque**. El Cargou corre hacia el rival, lo embiste y regresa por el suelo. El pie se estira y se recoge al correr.
- **Esquiva**. Salta hacia atrás, evita el golpe y aterriza sin perder PV.
- **Golpe de concha**. Al llegar al rival, repliega las antenas y gira la concha sin levantar el pie.
- **Multigolpe**. Mantiene el apoyo durante dos golpes rápidos y remata con la concha.
- **Recibir daño**. Retrocede con el impacto y recupera la postura.
- **Muerte**. Cae, baja las antenas y queda inmóvil con la barra de vida vacía. Pulsa **Reiniciar** para volver al principio.

La demostración conserva la pérdida de PV entre acciones. Al ver una acción por separado, ambos Dinos empiezan con la vida completa.

También puedes probar los modos originales **Ataque y defensa**, **En guardia** y **Tres Cargou**. Cambia entre [dojo](./combate/Dojo.png) y [volcán](./combate/Volcan.png), ajusta los PV máximos, pausa la secuencia o guarda la escena en PNG.

La vista aplica a los seis Dinos el factor `(PV máximos / 100) ** 0.65`. La sombra va separada con una opacidad del 45 %. El cuerpo se mantiene opaco. El tamaño de referencia del Cargou se ajustó visualmente junto a los demás Dinos.

[Duelo original en WebP](./combate/Cargou-combate.webp) · [GIF](./combate/Cargou-combate.gif) · [Ataque](./combate/Golpe.png) · [Impacto](./combate/Reaccion.png) · [Grupo](./combate/Grupo.png)

## Recursos para animación

Los [PNG individuales](./combate/Sprites/) y las [hojas por variante](./combate/Secuencias/) se exportaron con fondo transparente a 150 PV máximos. Cada hoja contiene 368 fotogramas en 8 columnas y 46 filas. El orden es de izquierda a derecha y de arriba abajo, empezando por el fotograma 0. Cada celda mide 92 × 72 px y el punto de apoyo está en (46, 62). La sombra, el desplazamiento por el terreno y los destellos se calculan en la escena.

| Secuencia                  | Fotogramas | Ritmo  | Repetición |
| -------------------------- | ---------- | ------ | ---------- |
| Reposo                     | 0–15       | 10 fps | Sí         |
| Ataque                     | 16–47      | 20 fps | No         |
| Defensa y reacción al daño | 48–71      | 20 fps | No         |
| Embestida                  | 72–119     | 20 fps | No         |
| Esquiva                    | 120–159    | 20 fps | No         |
| Golpe de concha            | 160–207    | 20 fps | No         |
| Multigolpe                 | 208–271    | 20 fps | No         |
| Recibir daño               | 272–311    | 20 fps | No         |
| Muerte                     | 312–367    | 20 fps | No         |

[tiempos.json](./combate/Secuencias/tiempos.json) guarda las poses, las velocidades y el punto de apoyo. Los primeros 72 fotogramas conservan sus índices originales. En las seis acciones nuevas, `start` se mide en segundos desde el principio de la secuencia completa y `contacts` indica los fotogramas de impacto desde el comienzo de la acción, contando desde cero. Los desplazamientos `dx` y `dy` se suman al punto de apoyo en las coordenadas lógicas del escenario de 488 × 300 a 150 PV. Para un lienzo de 610 × 375 se multiplican por 1,25. El visor recalcula las trayectorias al cambiar los PV.

## Edición y comprobación

- [ficha/modelo.js](./ficha/modelo.js) y [ficha/taller.js](./ficha/taller.js) dibujan la ficha y su selector de color.
- [cargou.js](./cargou.js) define las variantes y anima la concha, el pie, los ojos y las antenas.
- [movimientos.js](./movimientos.js) define las seis acciones, sus trayectorias y los momentos de impacto.
- [escena.js](./escena.js) coordina el combate, los retratos, las sombras y las posiciones. El visor reproduce las capas y los tiempos de `Announce` del motor. Los cuatro rótulos se generaron con `AnnounceText` a triple resolución y se incluyen en `assets/recursos.js`.
- [comprobar.cjs](./comprobar.cjs) comprueba ambos visores, los estados de la ficha y los cuadros de cada secuencia.

Con las dependencias del repositorio y Chromium de Playwright instalados, ejecuta desde la raíz del repositorio

```sh
node docs/cargou/comprobar.cjs
```

Para usar Microsoft Edge, define la variable de entorno `CARGOU_BROWSER` con el valor `msedge`. Añade `--exportar` al comando para regenerar los modelos SVG, los PNG de la ficha, los tonos, los sprites y las hojas de secuencias. Usa `--animar` por separado para generar el GIF y el WebP con la dependencia `sharp` de `app/server`.

Con `--senuelo` se comprueba la pasiva y se exportan sus dos animaciones de ejemplo. La prueba general también comprueba la habilidad sin volver a generar los archivos.

## Bocetos de referencia

La [lámina de las 13 variantes](./laminas/Cargou-13-variantes.png), [las piezas modulares](./laminas/Cargou-modular.png) y la [primera referencia de color](./laminas/Cargou-Ficha-Acero.png) documentan el diseño anterior a la paleta pastel.

## Créditos

El [paquete de Babaal](./assets/babaal.js) incorpora la ilustración de la invocación y los gráficos de burbuja e iniciativa de `@eternaltwin/dinorpg_animations` 1.0.10. El visor aplica la paleta blanca solo a las burbujas de Babaal.

Diseño basado en las referencias aportadas de Cargou. Los fondos, las barras, los retratos y los fotogramas de comparación de [assets/recursos.js](./assets/recursos.js) proceden de los recursos locales de DinoLegado y de `@eternaltwin/dinorpg_animations` 1.0.10 de Eternal Twin. Se adaptaron las paletas y la escala para esta demostración. Consulta los [créditos del proyecto](../../NOTICE.md) y la [licencia de los recursos de referencia](./assets/Licencia-dinorpg-animations.txt).
