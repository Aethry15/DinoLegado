# Cargou · Ficha y combate

Abre [el visor de combate](./index.html) en un navegador con la carpeta `docs/cargou` completa. Funciona sin conexión. Desde el visor puedes abrir [la ficha y sus paletas](./ficha/index.html) y [las 13 variantes con el cuerpo en tonos pastel](./combate/Variantes.png).

El taller es una propuesta visual. Los datos de vida, experiencia y daño son ejemplos locales. La especie queda fuera del juego activo.

![Cargou clásico contra Sirain en el dojo](./combate/Cargou-combate.gif)

## Ficha

![Ficha clásica con 150, 75 y 9 PV de un máximo de 150](./ficha/Estados.png)

El [modelo clásico](./ficha/Cargou.svg) usa una base de 190 × 165 con concha de color acero y cuerpo melocotón. **Todos (48)** permite combinar cualquiera de los 48 colores de concha con cualquiera de los 48 tonos pastel de cuerpo. Son 2.304 parejas posibles. Los filtros **General**, **Winks** y **Winks especial** conservan sus índices de origen. En **Combinaciones de ejemplo** hay 22 propuestas.

Los [colores de la ficha y de combate](./ficha/Tonos.json) se calculan a partir de una misma tabla. La ficha usa cinco tonos por color y el sprite de combate simplifica la luz, la sombra y el contorno. Las antenas siguen el color del cuerpo. Los ojos, los detalles propios de cada variante y la paleta de la concha mantienen su diseño.

![Comparación de los colores anteriores y pastel](./ficha/Comparacion.png)

[Ver doce combinaciones pastel](./ficha/Paletas.png)

- Por encima de la mitad de los PV, la ficha muestra el aspecto sano.
- Al llegar a la mitad o menos, aparecen rasguños.
- Entre 0 y 9 PV se muestra el mismo estado crítico. Se conservan los ojos, la postura y la silueta.

El taller exporta la [ficha](./ficha/Ficha.png), el retrato y la escena en PNG, además de los dibujos en SVG. El [boceto estático](./ficha/Cargou-combate.svg) del taller sirve para comparar colores. El [visor principal](./index.html) utiliza el dibujo de combate animado.

[Modelo transparente](./ficha/Modelo.png) · [Retrato](./ficha/Retrato.png)

## Las 13 variantes

La ficha vectorial editable corresponde al Clásico. El visor de combate aplica los tonos pastel a las 13 variantes, incluidos los retratos y los grupos. En la paleta de origen, Glaciar, Bruma, Rubí, Nácar, Trigo y Avellana ya tenían el tono aprobado y conservan sus fotogramas originales.

Al elegir **Animar con estos colores**, la pareja seleccionada se mantiene al cambiar de variante. Pulsa **Colores de la variante** para recuperar la combinación propia de cada una. Limón y Ámbar comparten dibujo y se distinguen por sus colores.

![Los 13 sprites junto a Pigmou y Sirain a 150 PV máximos](./combate/Variantes.png)

## Combate

En el centro del equipo izquierdo está el Cargou elegido. Prueba **Ataque y defensa**, **En guardia** o **Tres Cargou**. Cambia entre [dojo](./combate/Dojo.png) y [volcán](./combate/Volcan.png), ajusta los PV máximos, pausa la secuencia o guarda la escena en PNG.

La vista aplica a los seis Dinos el factor `(PV máximos / 100) ** 0.65`. La sombra va separada con una opacidad del 45 %. El cuerpo se mantiene opaco. El tamaño de referencia del Cargou se ajustó visualmente junto a los demás Dinos.

[Animación WebP sin pérdida](./combate/Cargou-combate.webp) · [GIF](./combate/Cargou-combate.gif) · [Ataque](./combate/Golpe.png) · [Impacto](./combate/Reaccion.png) · [Grupo](./combate/Grupo.png)

## Recursos para animación

Los [PNG individuales](./combate/Sprites/) y las [hojas por variante](./combate/Secuencias/) se exportaron con fondo transparente a 150 PV máximos. Cada hoja contiene 72 fotogramas en 8 columnas y 9 filas. El orden es de izquierda a derecha y de arriba abajo, empezando por el fotograma 0. Cada celda mide 92 × 72 px y el punto de apoyo está en (46, 62). La sombra, el desplazamiento por el terreno y los destellos se calculan en la escena.

| Secuencia                  | Fotogramas | Ritmo  | Repetición |
| -------------------------- | ---------- | ------ | ---------- |
| Reposo                     | 0–15       | 10 fps | Sí         |
| Ataque                     | 16–47      | 20 fps | No         |
| Defensa y reacción al daño | 48–71      | 20 fps | No         |

[tiempos.json](./combate/Secuencias/tiempos.json) guarda las poses, las velocidades y el punto de apoyo. El ejemplo animado dura 6,4 segundos y contiene 128 fotogramas a 20 fps.

## Edición y comprobación

- [ficha/modelo.js](./ficha/modelo.js) y [ficha/taller.js](./ficha/taller.js) dibujan la ficha y su selector de color.
- [cargou.js](./cargou.js) define las variantes y anima la concha, el pie, los ojos y las antenas.
- [escena.js](./escena.js) coordina el combate, los retratos, las sombras y las posiciones.
- [comprobar.cjs](./comprobar.cjs) comprueba ambos visores, los estados de la ficha y los cuadros de cada secuencia.

Con las dependencias del repositorio y Chromium de Playwright instalados, ejecuta desde la raíz del repositorio

```sh
node docs/cargou/comprobar.cjs
```

Para usar Microsoft Edge, define la variable de entorno `CARGOU_BROWSER` con el valor `msedge`. Añade `--exportar` al comando para regenerar los modelos SVG, los PNG de la ficha, los tonos, los sprites y las hojas de secuencias.

## Bocetos de referencia

La [lámina de las 13 variantes](./laminas/Cargou-13-variantes.png), [las piezas modulares](./laminas/Cargou-modular.png) y la [primera referencia de color](./laminas/Cargou-Ficha-Acero.png) documentan el diseño anterior a la paleta pastel.

## Créditos

Diseño basado en las referencias aportadas de Cargou. Los fondos, las barras, los retratos y los fotogramas de comparación de [assets/recursos.js](./assets/recursos.js) proceden de los recursos locales de DinoLegado y de `@eternaltwin/dinorpg_animations` 1.0.10 de Eternal Twin. Se adaptaron las paletas y la escala para esta demostración. Consulta los [créditos del proyecto](../../NOTICE.md) y la [licencia de los recursos de referencia](./assets/Licencia-dinorpg-animations.txt).
