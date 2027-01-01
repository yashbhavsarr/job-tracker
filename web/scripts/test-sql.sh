#!/usr/bin/env bash
# Always creates its own disposable PostgreSQL; no connection string is accepted.
set -euo pipefail
cd "$(dirname "$0")/.."
container=$(docker run -d --rm --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17)
trap 'docker stop "$container" >/dev/null 2>&1 || true' EXIT
for attempt in {1..60}; do
  if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres -d postgres >/dev/null 2>&1 &&
     docker exec "$container" psql -X -U postgres -d postgres -Atc 'select 1' >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
# Copy SQL into the isolated container so psql relative includes work normally.
docker cp docs "$container:/tmp/docs"
docker cp supabase/migrations "$container:/tmp/migrations"
docker exec "$container" mkdir -p /tmp/supabase
docker exec "$container" mv /tmp/migrations /tmp/supabase/migrations
sql() {
  echo "SQL: $1"
  docker exec "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -f "/tmp/$1"
}
sql docs/tests/rls-bootstrap.sql
for migration in supabase/migrations/*.sql; do
  case "$migration" in
    *20261226150000_resume_library.sql)
      # This script installs the mock Storage schema, applies the migration,
      # and asserts the policies before subsequently added columns exist.
      sql docs/tests/resumes.sql ;;
    *) sql "$migration" ;;
  esac
  case "$migration" in
    *20261224114525_jobtrack_initial.sql)
      sql docs/tests/rls-authorization.sql
      sql docs/tests/migration-integrity.sql ;;
    *20261225123000_save_application.sql)
      sql docs/tests/save-application.sql ;;
  esac
done
for test in interviews recruiters resume-integration tasks reminders productivity salary posting-identity apply-tracking; do
  sql "docs/tests/$test.sql"
done
echo "All migrations and 13 SQL regression scripts passed."
