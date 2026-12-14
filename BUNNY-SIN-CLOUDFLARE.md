# Servir el juego solo con Bunny, sin Cloudflare

En España, los operadores bloquean las direcciones de Cloudflare. Un jugador de allí no debe conectarse a Cloudflare en ningún momento: ni para cargar la página, ni para la API, ni para el captcha del registro.

## Situación actual

Así llega hoy una visita al juego (dicho en el sentido de las peticiones):

```
jugador → Bunny (pull zone 7192653) → origen-oficial-bunny.dinolegado.com (Cloudflare) → Cloudflare Tunnel → servidor
```

- El origen de Bunny es un nombre de Cloudflare servido por un túnel. Cuando `cloudflared` se corta, el jugador ve el **error 1033** de Cloudflare a través de Bunny.
- Cloudflare inyecta su analítica (`static.cloudflareinsights.com/beacon.min.js`) en el HTML que reciben los jugadores.
- El registro carga el captcha Turnstile desde `challenges.cloudflare.com`.

## Objetivo

```
jugador → Bunny → servidor
```

## 1. Captcha del registro: desafío propio en lugar de Turnstile

El servidor ya trae un desafío propio de prueba de trabajo, al estilo de ALTCHA (`app/server/src/Admission/proofOfWork.ts`):

- El servidor firma un acertijo y el navegador busca el número que lo resuelve. Tarda menos de 1 s de media y 1,7 s en el peor caso en un PC.
- El servidor comprueba la firma y la caducidad (10 minutos) y que cada solución se use una sola vez.
- No interviene ningún servicio externo.

En el lanzador privado del servidor oficial, cambiar el desafío de la política oficial:

```ts
import { proofOfWorkFromEnv } from './Admission/proofOfWork.js';

// antes: siteKey: '<clave de Turnstile>', verifyChallenge: (token, ip) => /* siteverify de Cloudflare */
official: {
	// ...resto de la política sin cambios
	proofOfWork: proofOfWorkFromEnv();
}
```

Y añadir al entorno del servidor una clave propia de 32 bytes:

```bash
ADMISSION_POW_KEY=$(openssl rand -hex 32)
```

Con `proofOfWork`, `/api/admission/documents` responde `proofOfWork: true` en lugar de `challengeSiteKey`, y el formulario ya no carga nada de Cloudflare. Mientras el lanzador siga pasando `siteKey` y `verifyChallenge`, todo funciona como antes, con Turnstile.

Si el servidor funciona con varias réplicas, cada una recuerda solo las soluciones que ha visto ella: hay que dar a todas la misma clave. Una misma solución podría aceptarse una vez en cada réplica, pero nunca después de caducar.

## 2. Bunny pide el juego directamente al servidor

1. Exponer el servidor por HTTPS en el puerto 443, con Caddy o nginx delante del cliente y de `/api`, y un certificado propio. Por ejemplo, con el nombre `origen.dinolegado.com` en DNS **sin proxy**, apuntando a la IP pública del servidor.
   - Si la conexión a internet usa CGNAT (no hay IP pública), Bunny no puede llegar al servidor. Hace falta una IP pública o un VPS que haga de puente.
2. En Bunny, crear una regla de borde («Edge Rule») que añada una cabecera a las peticiones hacia el origen: `X-Dinolegado-Origen: <secreto largo>`.
3. Darle al servidor el mismo secreto:
   ```bash
   DINOLEGADO_ORIGIN_SECRET=<el mismo secreto, 32 caracteres o más>
   ```
   Con eso, la API responde `403 originRejected` a todo lo que no llegue a través de Bunny. También conviene que el proxy (Caddy o nginx) rechace en el puerto 443 lo que no traiga la cabecera, y que el cortafuegos solo deje entrar las IP de Bunny (`https://bunnycdn.com/api/system/edgeserverlist`).
   - Por qué importa: el servidor confía en `X-Forwarded-For` (`trustProxy`). Sin este filtro, cualquiera que llegue directamente podría falsear su IP y saltarse los límites de peticiones y de registro.
   - Si alguna tarea local llama a la API sin pasar por Bunny, tiene que enviar también la cabecera.
4. Probar el nuevo origen con una pull zone de prueba: que cargue la página, iniciar sesión, mover un Dino y registrar una cuenta.
5. Cambiar el origen de la pull zone 7192653 a `https://origen.dinolegado.com`. Se puede volver atrás al instante poniendo de nuevo el origen anterior.
6. Pasados unos días sin problemas, borrar `origen-oficial-bunny.dinolegado.com` en Cloudflare y desinstalar `cloudflared`. Con eso desaparecen también la analítica inyectada y las cabeceras `cf-ray` y `cf-cache-status`.

## 3. Mientras tanto

- En el panel de Cloudflare, desactivar **Web Analytics / RUM** de `dinolegado.com`, para que deje de inyectarse `cloudflareinsights.com` en las páginas.
- En Bunny, configurar una página de error propia para cuando el origen no responda.

## 4. Opcional: DNS

Los servidores de nombres del dominio son de Cloudflare (`jen` y `zahir.ns.cloudflare.com`). Normalmente quien los consulta es el servidor de nombres del operador y no el jugador, pero si se quiere que nada dependa de Cloudflare, se puede pasar el DNS a Bunny DNS: copiar los registros y cambiar los servidores de nombres en el registrador.
