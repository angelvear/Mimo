# Mimo

Red social estilo Instagram centrada en mascotas, construida con **Spring Boot 3 (API REST + JWT)**, **PostgreSQL (Flyway)** y **HTML5 + Tailwind CSS + Vanilla JS**.

## Carpetas de protectoras

En el perfil de una protectora registrada, abre **Publicaciones → Nueva carpeta** y escribe el nombre del animal. Para organizar publicaciones existentes, pulsa **Mover fotos**, marca las fotos y elige **Mover**. La vista **Perfil** muestra primero las carpetas y después las fotos sueltas. Al pulsar **Mover fotos** en esta vista se muestran todas las fotos para poder reorganizarlas. Dentro de una carpeta, **Mover fotos** permite trasladar sus fotos a otra carpeta o elegir **Sin carpeta** para dejarlas sueltas.

Cada publicación puede estar en una carpeta. En **Nueva foto** puedes elegirla o crearla, también si publicas una ficha de adopción. Todos los usuarios de Mimo pueden abrir las carpetas con fotos desde el perfil. Solo la protectora puede organizarlas o ver las carpetas vacías. Inicio muestra cada publicación por separado. Las fotos siguen siendo públicas y conservan sus comentarios, me gusta y etiquetas de adopción al moverlas o eliminar la carpeta.

La migración V9 requiere PostgreSQL 15 o posterior. Se aplica al arrancar con Flyway.

## Render y Supabase

Render ejecuta el servicio web Docker. Supabase aloja PostgreSQL y el contenido multimedia. Spring Boot mantiene la autenticación de los usuarios de Mimo.

1. Abre un proyecto dedicado en [Supabase](https://supabase.com/dashboard). Elige una región próxima a Frankfurt para reducir latencia.
2. En [Render](https://dashboard.render.com/blueprints) selecciona **New → Blueprint**, conecta el repositorio privado **angelvear/Mimo** y revisa [render.yaml](render.yaml). Solo se crea un servicio web. Si ya existe, añade las variables en Environment antes de sincronizar el Blueprint, porque Render solo solicita las variables con sync desactivado durante la creación inicial.
3. Configura estos cuatro valores únicamente en el servidor.

| Variable | Dónde encontrar el valor |
| --- | --- |
| SUPABASE_PROJECT_REF | Identificador del proyecto en Project Settings. Solo la parte que precede a .supabase.co |
| SUPABASE_POOLER_HOST | En Connect → Session pooler, copia únicamente el host que termina en .pooler.supabase.com. Sin protocolo, usuario ni puerto |
| SUPABASE_DB_PASSWORD | Contraseña de PostgreSQL del proyecto, sin codificar como URL |
| SUPABASE_SERVICE_KEY | Project Settings → API Keys → Secret keys. Usa una clave de servidor sb_secret_ dedicada. También se admite la antigua service_role |

4. Aplica la configuración. Render genera JWT_SECRET y usa los perfiles render,supabase. La app abre una conexión TLS al [pooler de sesión](https://supabase.com/docs/guides/database/connecting-to-postgres) en el puerto 5432. Flyway prepara el esquema mimo. No lo añadas a los esquemas expuestos por la Data API.
5. Comprueba /api/health y registra una cuenta de prueba. Verifica las tablas en el esquema mimo. Sube una foto y un vídeo, recarga y comprueba el bucket en Storage. El acceso de demostración está desactivado. Para Google real configura GOOGLE_CLIENT_ID y autoriza el origen HTTPS en Google.

### Privacidad y almacenamiento

En la primera subida de contenido público el servidor crea el bucket público mimo-media si no existe. No cambia los permisos de un bucket privado. Las fotos y los vídeos de las publicaciones y las fichas de adopción se descargan con su enlace público. No publiques documentos o datos privados. Las escrituras pasan por la aplicación y no requieren una política de escritura pública. Consulta [acceso a buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals) y [claves de servidor](https://supabase.com/docs/guides/getting-started/api-keys). No subas claves al repositorio.

La configuración inicia un entorno independiente. No importa ni borra datos de Docker o de otra base de Render. Si existe un entorno anterior con datos, planifica su copia y la de sus archivos antes de cambiar el servicio. Las herramientas de administración locales apuntan al PostgreSQL local.

Para probar Supabase desde Docker Compose copia .env.example a .env, establece SPRING_PROFILES_ACTIVE=supabase y las cuatro variables anteriores, y sustituye JWT_SECRET por un valor aleatorio privado de al menos 32 caracteres. El contenedor PostgreSQL local seguirá disponible pero la app usará Supabase.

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

## Registro e inicio con Google en Render

En local utiliza correo y contraseña. El acceso de Bruno solo sirve para explorar la instalación local.

1. Crea un cliente de tipo Aplicación web en [Google Auth Platform](https://console.cloud.google.com/auth/clients). Configura la audiencia y los datos de marca de Mimo si Google lo solicita.
2. En Orígenes autorizados de JavaScript añade https://mimo-web-9ink.onrender.com sin ruta ni barra final. Para las pruebas locales puedes añadir http://localhost y http://localhost:8085. Se usa una ventana emergente con callback de JavaScript.
3. En Render abre mimo-web → Environment → Edit → Add variable. Define GOOGLE_CLIENT_ID con el ID público completo que acaba en .apps.googleusercontent.com y elige Save and deploy. No se necesita un secreto de cliente.
4. Abre /api/auth/config y confirma que googleClientId contiene el ID. Comprueba Crear cuenta e Iniciar sesión. La primera autenticación crea una cuenta de Mimo, las posteriores usan el identificador de Google. Las cuentas de correo existentes conservan su método original sin vinculación automática.

## Instalar Mimo como PWA

Abre la web HTTPS en Chrome para Android y pulsa Instalar Mimo cuando aparezca o usa el menú del navegador y Añadir a la pantalla de inicio. En Safari para iPhone, usa Compartir y Añadir a pantalla de inicio. Se abre en modo independiente. En desarrollo usa localhost.

El service worker guarda únicamente el logotipo y la página de recuperación sin conexión. El contenido social y las solicitudes requieren Internet. Al cambiar los recursos guardados, incrementa la versión de la caché en sw.js.

### Adjuntos de mensajes privados

El primer envío de un adjunto crea un bucket privado con el nombre de SUPABASE_BUCKET seguido de `-chat` (por defecto `mimo-media-chat`). Mantén ese bucket privado, sin políticas que permitan el acceso directo a clientes. El servidor comprueba la participación en el chat antes de entregar cada archivo y rechaza las subidas si detecta un bucket público al inicializarlo. Con Docker local, los adjuntos se guardan en el volumen petgram_chat separado de uploads.

Cada mensaje admite una foto JPG, PNG o WebP de hasta 10 MB o un vídeo MP4 o WebM de hasta 50 MB, con texto opcional. El chat requiere conexión. Los vídeos se descargan al pulsar el botón de reproducción.

### Perfil de protectora

En la creación del perfil, «Registrar una protectora» permite introducir el nombre, el logo y la presentación de una entidad sin registrar animales como cuentas. Las cuentas existentes pueden solicitar el alta en Adoptar → Protectoras. La verificación sigue siendo manual en la tabla shelters. El registro no concede la insignia.

Una vez verificada, la entidad puede compartir una foto normal, marcar «Publicar también en adopción» o usar «Dar en adopción» en una foto propia aún sin ficha. Si crea una ficha como protectora desde Adoptar, la portada se publica también en el feed. El perfil y sus seguidores son comunes. Cada ficha conserva sus propias solicitudes. Retirar una ficha conserva la publicación sin etiqueta. Eliminar solo la publicación mantiene la ficha activa.

Prueba con dos cuentas personales independientes de las cuentas de demostración compartidas. Verifica la primera en la base de pruebas y usa la segunda para abrir la etiqueta en Inicio, completar las preferencias y confirmar una solicitud. En la primera cuenta, revisa Adoptar → Solicitudes y cambia el estado en Mis fichas para comprobar que la etiqueta deja de admitir nuevas solicitudes.
