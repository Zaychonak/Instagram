#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
root="$PWD"
if [[ ! -f .local/libraries.tar.gz ]]; then
    docker compose up -d --build
    echo "Откройте http://127.0.0.1:8080/"
    exit
fi
umask 077
command -v redis-server >/dev/null || { echo 'Установите Redis командой sudo apt install redis-server'; exit 1; }
command -v python3.12 >/dev/null || { echo 'Для автономного запуска нужен Python 3.12.'; exit 1; }
runtime="$root/.local"
if [[ ! -f "$runtime/ready" ]]; then
    tar -xzf "$runtime/libraries.tar.gz" -C "$runtime"
    touch "$runtime/ready"
fi
export PYTHONPATH="$runtime/site-packages"
pg="$runtime/pgserver/pginstall/bin"
export LD_LIBRARY_PATH="$pg/../lib"
export DJANGO_SECRET_FILE="$runtime/secret"
export POSTGRES_USER=instagram POSTGRES_DB=postgres POSTGRES_PASSWORD='' POSTGRES_PORT=55419
export POSTGRES_HOST="$(mktemp -d /tmp/instagram.XXXXXXXX)"
export REDIS_URL="unix://$POSTGRES_HOST/redis.sock"
export PYTHON_DOTENV_DISABLED=1
data="$runtime/db"
if [[ ! -f "$data/PG_VERSION" ]]; then
    "$pg/initdb" -D "$data" -U instagram -A trust --no-locale --encoding=UTF8 > "$runtime/init.log"
fi
"$pg/pg_ctl" -D "$data" -l "$runtime/pg.log" -o "-k $POSTGRES_HOST -p 55419 -c listen_addresses=''" -w start
cleanup(){
    if [[ -n "${redis_pid:-}" ]]; then kill "$redis_pid" 2>/dev/null || true; fi
    "$pg/pg_ctl" -D "$data" -m fast -w stop
    rmdir "$POSTGRES_HOST" 2>/dev/null || true
}
trap cleanup EXIT
redis-server --port 0 --unixsocket "$POSTGRES_HOST/redis.sock" --save '' --dir "$runtime" > "$runtime/redis.log" &
redis_pid=$!
cd backend
python3.12 manage.py migrate --noinput
python3.12 manage.py seed_db
python3.12 -m uvicorn local_app:app --host 127.0.0.1 --port "${PORT:-8080}"
