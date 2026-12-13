import gzip
import json
import os
from pathlib import Path

import psycopg

from .prepare import COLUMNS, DATA, digest

ROOT = DATA.parent
DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://airwise:airwise@localhost:5432/airwise")
REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
MANIFEST = json.loads((DATA / "manifest.json").read_text())
REVISION = MANIFEST["sha256"][:16]


def load(conn):
    """Replace the extract and refresh its summaries in the same transaction."""
    source = DATA / "mco-2025.csv.gz"
    if digest(source) != MANIFEST["sha256"]:
        raise ValueError("Flight extract checksum differs from data/manifest.json")
    with conn.transaction(), conn.cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(2025001)")
        cur.execute(Path(__file__).with_name("schema.sql").read_text())
        cur.execute("SELECT 1 FROM airwise.imports WHERE revision = %s", (REVISION,))
        if cur.fetchone():
            return False
        cur.execute("TRUNCATE airwise.flights, airwise.imports")
        columns = ", ".join(COLUMNS)
        with (
            gzip.open(source) as stream,
            cur.copy(
                f"COPY airwise.flights ({columns}) FROM STDIN WITH (FORMAT CSV, HEADER MATCH)"
            ) as copy,
        ):
            while block := stream.read(1024 * 1024):
                copy.write(block)
        cur.execute(
            "SELECT count(*), count(DISTINCT EXTRACT(month FROM flight_date)) FROM airwise.flights"
        )
        if cur.fetchone() != (MANIFEST["flights"], 12):
            raise ValueError("Incomplete flight extract")
        cur.execute("REFRESH MATERIALIZED VIEW airwise.buckets")
        cur.execute("ANALYZE airwise.flights")
        cur.execute("ANALYZE airwise.buckets")
        cur.execute("INSERT INTO airwise.imports (revision) VALUES (%s)", (REVISION,))
    return True


if __name__ == "__main__":
    with psycopg.connect(DATABASE_URL) as conn:
        action = "Imported" if load(conn) else "Already loaded"
        print(f"{action} {MANIFEST['flights']:,} flights ({REVISION})")
