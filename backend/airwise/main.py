from contextlib import asynccontextmanager
from time import perf_counter

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from psycopg_pool import ConnectionPool

from .db import DATABASE_URL, REVISION, ROOT
from .reports import cache_client, cached_report, catalog, report


@asynccontextmanager
async def lifespan(app):
    with (
        ConnectionPool(DATABASE_URL, min_size=1, max_size=8, timeout=5) as pool,
        cache_client() as cache,
    ):
        with pool.connection() as conn:
            app.state.catalog = catalog(conn)
        app.state.routes = {"ALL"} | {d["code"] for d in app.state.catalog["destinations"]}
        app.state.pool, app.state.cache = pool, cache
        yield


app = FastAPI(title="Airwise", version="1.0.0", lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=1000, compresslevel=4)


@app.get("/api/health")
def health():
    """Redis is optional. A database failure makes the service unavailable."""
    with app.state.pool.connection() as conn:
        conn.execute("SELECT 1")
    return {"status": "ok", "revision": REVISION}


@app.get("/api/catalog.json")
def destinations():
    return app.state.catalog


@app.get("/api/routes/{route}.json")
def route_report(route: str):
    """Monthly, hourly and carrier counts for a destination IATA code or ALL."""
    if route not in app.state.routes:
        raise HTTPException(404, "Unknown destination")

    def fetch():
        with app.state.pool.connection() as conn:
            return report(conn, route)

    started = perf_counter()
    payload, status = cached_report(app.state.cache, route, fetch)
    elapsed = (perf_counter() - started) * 1000
    return Response(
        payload,
        media_type="application/json",
        headers={
            "X-Cache": status,
            "Server-Timing": f"report;dur={elapsed:.2f}",
        },
    )


dist = ROOT / "web" / "dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True), name="web")
