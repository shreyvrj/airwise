"""Write the same resources returned by FastAPI for a static Pages deployment."""

import psycopg

from .db import DATABASE_URL, ROOT
from .reports import catalog, encode, report


def export(conn, folder):
    index = catalog(conn)
    routes = folder / "routes"
    routes.mkdir(parents=True, exist_ok=True)
    for route in ["ALL", *(d["code"] for d in index["destinations"])]:
        (routes / f"{route}.json").write_bytes(report(conn, route))
    (folder / "catalog.json").write_bytes(encode(index))
    print(f"Exported {len(index['destinations'])} destinations plus ALL")


if __name__ == "__main__":
    dist = ROOT / "web" / "dist"
    if not (dist / "index.html").exists():
        raise SystemExit("Run npm run build in web/ first.")
    with psycopg.connect(DATABASE_URL) as db:
        export(db, dist / "api")
    (dist / ".nojekyll").touch()
