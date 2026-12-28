#!/bin/sh
set -eu
if [ "${SPRING_PROFILES_ACTIVE:-}" = render ]; then
  : "${RENDER_DATABASE_URL:?Missing private Render Postgres URL}"
  : "${DB_USERNAME:?Missing database user}" "${DB_PASSWORD:?Missing database password}" "${JWT_SECRET:?Missing JWT secret}"
  # Keep credentials separate from the JDBC URL and from startup logs.
  export DB_URL="jdbc:postgresql://${RENDER_DATABASE_URL##*@}"
  unset RENDER_DATABASE_URL
fi
exec java -jar app.jar
