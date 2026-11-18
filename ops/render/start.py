"""Entrypoint for running TezMarket Express & POS inside Render Free Docker."""

import os
from pathlib import Path
import shutil
import sys

ROOT = Path(__file__).resolve().parent.parent.parent
DEFAULT_SEED_DB = Path("/app/seed/tezmarket.sqlite3")
DEFAULT_RUNTIME_DB = "/tmp/tezmarket/tezmarket.sqlite3"


def main() -> int:
    port_raw = (os.environ.get("PORT") or "10000").strip()
    port = int(port_raw)
    if not 1 <= port <= 65535:
        raise ValueError(f"PORT must be between 1 and 65535, got {port_raw!r}")

    db_path = Path((os.environ.get("ASHNA_DB_PATH") or DEFAULT_RUNTIME_DB).strip())
    seed_path = Path((os.environ.get("TEZMARKET_SEED_DB") or str(DEFAULT_SEED_DB)).strip())

    if not db_path.exists():
        db_path.parent.mkdir(parents=True, exist_ok=True)
        if seed_path.exists():
            tmp_path = db_path.with_name(f".{db_path.name}.tmp.{os.getpid()}")
            shutil.copyfile(seed_path, tmp_path)
            os.replace(tmp_path, db_path)

    env = dict(os.environ)
    env["ASHNA_DB_PATH"] = str(db_path)
    os.chdir(ROOT)

    argv = [
        sys.executable,
        "-m",
        "uvicorn",
        "app.main:app",
        "--host",
        "0.0.0.0",
        "--port",
        str(port),
        "--proxy-headers",
        "--forwarded-allow-ips=*",
    ]
    os.execvpe(sys.executable, argv, env)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
