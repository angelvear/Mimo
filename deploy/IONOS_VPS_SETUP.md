# Mimo en IONOS con Ubuntu 24.04 LTS

## 1. Preparar el servidor y conservar el correo

Como punto de partida, busca VPS Linux S con 2 vCPU, 2 GB de RAM y 80 GB NVMe. Confirma los recursos en la [oferta vigente de IONOS](https://www.ionos.es/servidores/vps) y elige un plan equivalente si cambia la ficha. Instala Ubuntu 24.04 LTS sin panel web. Antes de cancelar Hosting Plus, confirma con IONOS que el dominio y los buzones seguirán activos, separa los contratos si procede y guarda una copia del correo. Mantén el hosting anterior hasta verificar la migración.

En el firewall del Cloud Panel permite entradas TCP 22 (SSH, limita a tu IP si es fija), TCP 80 y 443, y UDP 443 para HTTP/3. Cierra las demás entradas. PostgreSQL y Spring solo se comunican por redes Docker. Usa una clave SSH.

## 2. Instalar Docker y descargar el proyecto

Conecta con `ssh root@IP_DEL_VPS`. Ejecuta los bloques como root en un VPS nuevo. Se usa el [repositorio oficial de Docker](https://docs.docker.com/engine/install/ubuntu/).

```bash
apt update
apt install -y ca-certificates curl git openssl cron
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu noble stable" > /etc/apt/sources.list.d/docker.list
apt update
apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker cron
docker compose version
git clone https://github.com/angelvear/Mimo.git /opt/mimo
cd /opt/mimo
test -f docker-compose.prod.yml
```

Si falta el fichero, verifica que la rama descargada ya contiene este kit. Para un repositorio privado usa credenciales de solo lectura. El arranque crea una base vacía. Si tienes usuarios o imágenes en otro entorno, migra y verifica esos datos antes de cambiar el DNS.

## 3. Configurar el entorno

Solo la primera vez, cambia ejemplo.es por tu dominio sin www y ejecuta el bloque. Guarda los secretos en un gestor de contraseñas.

```bash
cd /opt/mimo
(
  set -euC
  umask 077
  sed -e 's/^APP_DOMAIN=.*/APP_DOMAIN=ejemplo.es/' \
      -e "s/CAMBIAR_PASSWORD/$(openssl rand -hex 32)/" \
      -e "s/CAMBIAR_JWT/$(openssl rand -hex 64)/" deploy/.env.prod.example > .env.prod
)
chmod 600 .env.prod
nano .env.prod
docker compose -f docker-compose.prod.yml --env-file .env.prod config -q
```

Verifica que los dos marcadores CAMBIAR se han sustituido. Para Google, autoriza el origen JavaScript `https://ejemplo.es` en el cliente web y rellena GOOGLE_CLIENT_ID. Déjalo vacío si no lo usas. El JWT dura 7 días por defecto. Cambiar JWT_SECRET invalida sesiones. PostgreSQL solo usa POSTGRES_* para inicializar el volumen nuevo. Cambiar la contraseña después exige cambiarla también en la base.

Compose traduce POSTGRES_* a DB_URL, DB_USERNAME y DB_PASSWORD. Fija SERVER_PORT=8080, SPRING_PROFILES_ACTIVE=prod, JAVA_TOOL_OPTIONS, STORAGE_PROVIDER=local y STORAGE_LOCAL_DIR=/app/uploads. El perfil prod habilita las cabeceras reenviadas y desactiva la demo. No expongas 8080. Spring admite 50 MB por archivo y 202 MB por petición. WebMvcConfig admite cualquier origen para /api/**. No hay variables SMTP ni de CORS. PORT y las variables SUPABASE_* de Render no hacen falta.

## 4. DNS y HTTPS

En IONOS, abre Dominios y SSL → tu dominio → DNS. Guarda los valores previos. Configura dos registros A, uno para @ y otro para www, ambos con la IPv4 pública del VPS. Retira un CNAME incompatible de www y corrige registros AAAA que apunten a otro servidor. Conserva MX, SPF, DKIM, DMARC y demás registros de correo. Comprueba con `getent ahostsv4 ejemplo.es` y `getent ahostsv4 www.ejemplo.es`.

```bash
cd /opt/mimo
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
dc() { docker compose -f docker-compose.prod.yml --env-file .env.prod "$@"; }
dc ps
dc logs --tail=80 caddy app
curl -fsS https://ejemplo.es/api/health
curl -I 'https://www.ejemplo.es/adoptar.html?prueba=1'
```

Espera a que db y app aparezcan healthy. Caddy solicita y renueva ambos certificados automáticamente. Comprueba que www redirige al dominio principal conservando ruta y consulta. Si falla, revisa DNS, firewall y los registros de Caddy. Sube una foto, guarda su URL, ejecuta `dc restart`, espera a que vuelva la API y abre la foto en una ventana privada. Comprueba también un adjunto de chat con tu sesión. Los volúmenes pgdata, uploads, chat, caddy_data y caddy_config sobreviven a la recreación. Evita `down -v`, que los elimina.

## 5. Copia diaria y recuperación

```bash
cd /opt/mimo
chmod 750 deploy/backup.sh
bash deploy/backup.sh
ls -lh /var/backups/mimo/*/
echo '15 3 * * * root /bin/bash /opt/mimo/deploy/backup.sh >> /var/log/mimo-backup.log 2>&1' > /etc/cron.d/mimo
chmod 644 /etc/cron.d/mimo
```

A las 03:15 del servidor se guarda un volcado comprimido y un tar de uploads y private-chat. Se eliminan copias de más de 14 días tras una copia correcta. Revisa el registro, el espacio libre y la fecha de la última copia. Son copias completas y contienen datos privados. Guarda otra copia cifrada fuera del VPS y protege .env.prod por separado. El volcado y los ficheros se leen en momentos distintos. Evita escrituras durante una migración.

Ensaya la restauración en un VPS aislado con volúmenes vacíos, la misma versión del código y .env.prod. Sustituye la ruta por la copia transferida. Comprueba los datos antes de servir tráfico.

```bash
cd /opt/mimo
dc() { docker compose -f docker-compose.prod.yml --env-file .env.prod "$@"; }
copia=/var/backups/mimo/AAAAMMDDTHHMMSSZ
dc up -d --wait db
dc exec -T db sh -ec 'pg_restore -e --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$copia/db.dump"
dc build app
dc run --rm -T --no-deps --entrypoint tar app -xzf - -C /app < "$copia/media.tar.gz"
dc up -d --wait app
dc exec -T app wget -qO- http://127.0.0.1:8080/api/health
```

## 6. Actualizar

```bash
cd /opt/mimo
bash deploy/backup.sh && git pull --ff-only && docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build --wait
docker compose -f docker-compose.prod.yml --env-file .env.prod exec caddy caddy reload --config /etc/caddy/Caddyfile
curl -fsS https://ejemplo.es/api/health
```

Revisa las migraciones antes de actualizar. Si la compilación agota la RAM, amplía temporalmente el VPS. Conserva el nombre del proyecto mimo-prod para reutilizar los volúmenes.
