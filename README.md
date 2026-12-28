# Mimo

Red social estilo Instagram centrada en mascotas, construida con **Spring Boot 3 (API REST + JWT)**, **PostgreSQL (Flyway)** y **HTML5 + Tailwind CSS + Vanilla JS**.

## Prueba en Render

En [Render](https://dashboard.render.com/blueprints) selecciona **New → Blueprint**, conecta el repositorio privado **angelvear/Mimo** y revisa que ambos recursos indiquen Free antes de aplicar. El archivo [render.yaml](render.yaml) define el servicio Docker y una base PostgreSQL 16 independiente en Frankfurt. Render genera la clave JWT y aporta las credenciales de la base por la red privada. Flyway crea las tablas desde cero. Los datos locales quedan en Docker.

Comprueba /api/health y registra una cuenta con correo. El perfil render desactiva los accesos de demostración. Las fichas ficticias de adopción sirven de muestra. Para Google real configura GOOGLE_CLIENT_ID y autoriza el origen HTTPS en Google.

El [plan gratuito de Render](https://render.com/docs/free) es temporal. Exporta la base antes de que caduque a los 30 días. Las fotos y los vídeos subidos al disco local se pierden al reiniciar, redesplegar o suspender el servicio. Usa datos de prueba. Para conservar los archivos desde la primera subida, configura un bucket público de Supabase Storage y las variables STORAGE_PROVIDER=supabase, SUPABASE_URL, SUPABASE_SERVICE_KEY y SUPABASE_BUCKET en el servicio web. Mantén SPRING_PROFILES_ACTIVE=render para conservar PostgreSQL en Render. Nunca guardes las claves en Git.

Consulta [Adopciones](ADOPCIONES.md) para el funcionamiento de la galería y las solicitudes.

## Ejecución en local con Docker (Recomendado para empezar)

```powershell
cd Mimo
docker compose up -d --build
```

Abre en el navegador: **http://localhost:8085**

- **Base de datos local**: PostgreSQL 16 en puerto `5433` (`petgram` / `petgram_local_pwd`).
- **Imágenes subidas**: guardadas en el volumen persistente `petgram_uploads` (`/app/uploads`).
- **Cuentas de prueba precargadas**:
  - `bruno@petgram.local` / `petgram123`
  - `mishi@petgram.local` / `petgram123`
  - `copito@petgram.local` / `petgram123`
  - `kiwi@petgram.local` / `petgram123`

## Paso a Supabase Gratuito más adelante

Cuando quieras conectar la versión gratuita de Supabase sin tocar código:
1. Crea un proyecto gratuito en Supabase y copia la cadena JDBC del **Transaction Pooler (puerto 6543)**.
2. Crea un bucket público llamado `petgram-media` en **Supabase Storage**.
3. Copia `.env.example` a `.env` y define:
   - `SPRING_PROFILES_ACTIVE=supabase`
   - `STORAGE_PROVIDER=supabase`
   - `SUPABASE_DB_URL`, `SUPABASE_DB_USER`, `SUPABASE_DB_PASSWORD`
   - `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPABASE_BUCKET=petgram-media`
