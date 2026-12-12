# DinoLegado · Fuente de producción 0.19.8 con historial del clan

Esta rama consolida el código oficial, las pruebas y las 119 migraciones. Incluye el historial del clan, el catálogo oficial de Fuerza Bruta y la traducción en español de la pantalla de desafío. Conserva los avisos de `LICENSE` y `NOTICE.md`. El parche de Nimbao queda fuera de esta revisión. Para desplegar el servicio utiliza la distribución privada y su procedimiento de Ubuntu.

## Entorno de desarrollo

Usa Node.js 22 y pnpm 10.12.1. `RECURSOS-LOCALES.sha256` identifica los recursos que se deben recuperar de la distribución privada asociada a esta versión. En Bash, sitúate en la raíz del repositorio y ajusta la ruta del archivo extraído.

```bash
dist=/ruta/a/la/distribucion-extraida
while IFS= read -r fila; do
  archivo=${fila:66}
  install -D -- "$dist/copia/$archivo" "$archivo"
done < RECURSOS-LOCALES.sha256
sha256sum --strict --check RECURSOS-LOCALES.sha256
pnpm install --frozen-lockfile
pnpm --filter @dinorpg/server run prisma:generate
pnpm build
```

Configura `DATABASE_URL` con una base PostgreSQL de desarrollo independiente antes de generar Prisma. Los archivos recuperados mediante `RECURSOS-LOCALES.sha256` son para uso local. Conserva las credenciales, configuraciones activas y respaldos fuera del repositorio.

El catálogo de Fuerza Bruta está en `app/server/prisma/seeds/forcebrutTournamentOpponents.json`. La carga inicial de Prisma incorpora los 40 rivales en los escalones vacíos y conserva las filas que ya existen.
