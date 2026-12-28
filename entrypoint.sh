#!/bin/sh
set -eu
case ",${SPRING_PROFILES_ACTIVE:-}," in
  *,supabase,*)
    : "${SUPABASE_PROJECT_REF:?Missing project reference}" "${SUPABASE_POOLER_HOST:?Missing session pooler hostname}"
    : "${SUPABASE_DB_PASSWORD:?Missing database password}" "${SUPABASE_SERVICE_KEY:?Missing backend key}" "${JWT_SECRET:?Missing JWT secret}"
    case "$SUPABASE_PROJECT_REF" in *[!a-z0-9]*) echo "Invalid project reference" >&2; exit 1;; esac
    case "$SUPABASE_POOLER_HOST" in
      *[!a-z0-9.-]*) echo "Enter just the Session pooler hostname" >&2; exit 1;;
      *.pooler.supabase.com) ;;
      *) echo "Invalid Session pooler hostname" >&2; exit 1;;
    esac
    ;;
  *,render,*) echo "Activate both render and supabase profiles" >&2; exit 1;;
esac
exec java -jar app.jar
