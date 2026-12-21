#!/usr/bin/env bash
# The local database, in Docker (ADR-0024). Usage: database/db.sh start | reset | migrate | test | check | stop
#
# It only ever touches the container below: nothing here takes a URL, so it cannot reach another database.
set -euo pipefail
cd "$(dirname "$0")/.."

readonly NAME=condominia-db PORT=54330

psql_in() { docker exec -i "$NAME" psql -v ON_ERROR_STOP=1 -qX -U postgres "$@"; }

wait_until_ready() {
  # Over TCP: while it initializes, the server only listens on its socket, and then restarts.
  for _ in $(seq 60); do
    docker exec "$NAME" pg_isready -q -h 127.0.0.1 -U postgres && return
    sleep 0.5
  done
  echo "La base no arrancó. Mira: docker logs $NAME" >&2
  exit 1
}

migrate() { pnpm exec drizzle-kit migrate; }

reset() {
  psql_in -d postgres -c "drop database if exists condominia with (force)" -c "create database condominia"
  migrate
  # Local only. A deployed database gets another password, which is a secret.
  psql_in -d condominia -c "alter role condominia_server password 'condominia'"
  # seed.local.sql is optional and not in git: the personal users of each developer.
  local seed
  for seed in database/seed.sql database/seed.local*.sql; do
    [[ ! -f "$seed" ]] || psql_in -d condominia < "$seed"
  done
}

start() {
  docker build -q -t "$NAME" database > /dev/null
  if [[ -z "$(docker ps -aq -f "name=^$NAME\$")" ]]; then
    # Only from this machine: the password is public.
    docker run -d --name "$NAME" -p "127.0.0.1:$PORT:5432" -e POSTGRES_PASSWORD=postgres -v "$NAME:/var/lib/postgresql" "$NAME" > /dev/null
  else
    docker start "$NAME" > /dev/null
  fi
  wait_until_ready
  if [[ -z "$(psql_in -d postgres -Atc "select 1 from pg_database where datname = 'condominia'")" ]]; then reset; fi
}

run_tests() {
  docker exec "$NAME" rm -rf /tmp/tests
  docker cp -q database/tests "$NAME:/tmp/tests"
  docker exec "$NAME" pg_prove -U postgres -d condominia --ext .sql -r /tmp/tests
}

# src/postgres/schema.ts and the migrations say the same: there is nothing left to generate.
check() {
  local before after
  before="$(git status --porcelain database/migrations)"
  pnpm exec drizzle-kit generate --name pending
  after="$(git status --porcelain database/migrations)"
  [[ "$before" == "$after" ]] || {
    echo "schema.ts cambió sin su migración. Revisa la que se acaba de generar, o bórrala." >&2
    exit 1
  }
}

case "${1:-}" in
  start | reset | migrate | check) "$1" ;;
  test) run_tests ;;
  stop) docker stop "$NAME" > /dev/null ;;
  *)
    echo "Uso: database/db.sh start | reset | migrate | test | check | stop" >&2
    exit 2
    ;;
esac
