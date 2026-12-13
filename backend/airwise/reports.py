"""JSON shared by the live API and the read-only demo."""

import json
import logging

from psycopg.rows import dict_row
from redis import Redis
from redis.backoff import NoBackoff
from redis.exceptions import RedisError
from redis.retry import Retry

from .db import MANIFEST, REDIS_URL, REVISION

LOG = logging.getLogger(__name__)
TTL = 3600

BUCKETS = """
    SELECT carrier, month, hour, flights, on_time, late, cancelled, diverted,
           carrier_min, weather_min, nas_min, security_min, late_aircraft_min, under_30, under_60, under_120
    FROM airwise.buckets
    WHERE route = %s
    ORDER BY carrier, month, hour
"""

# Same columns and ordering as BUCKETS. Kept for correctness tests and timings.
BASELINE = """
    SELECT carrier, month, hour, count(*) AS flights,
           sum(on_time) AS on_time, sum(late) AS late, sum(cancelled) AS cancelled,
           sum(diverted) AS diverted, sum(carrier_min) AS carrier_min,
           sum(weather_min) AS weather_min, sum(nas_min) AS nas_min,
           sum(security_min) AS security_min, sum(late_aircraft_min) AS late_aircraft_min,
           count(*) FILTER (WHERE cancelled=0 AND diverted=0 AND arrival_delay < 30) AS under_30,
           count(*) FILTER (WHERE cancelled=0 AND diverted=0 AND arrival_delay < 60) AS under_60,
           count(*) FILTER (WHERE cancelled=0 AND diverted=0 AND arrival_delay < 120) AS under_120
    FROM airwise.outcomes
    {predicate}
    GROUP BY carrier, month, hour
    ORDER BY carrier, month, hour
"""


# Distinct query shapes let PostgreSQL plan a filtered index scan separately
# from an airport-wide aggregation even after psycopg prepares the query.
BASELINE_ALL = BASELINE.format(predicate="")
BASELINE_ROUTE = BASELINE.format(predicate="WHERE dest = %s")


def cache_client():
    return Redis.from_url(
        REDIS_URL,
        socket_timeout=0.2,
        socket_connect_timeout=0.2,
        retry=Retry(NoBackoff(), 0),
    )


def encode(obj):
    return json.dumps(obj, separators=(",", ":")).encode()


def catalog(conn):
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT revision FROM airwise.imports")
        if cur.fetchone() != {"revision": REVISION}:
            raise RuntimeError("Run python -m airwise.db to load the matching data revision")
        cur.execute("""
            SELECT dest AS code, min(city) AS city, count(*) AS flights,
                   array_agg(DISTINCT carrier ORDER BY carrier) AS carriers
            FROM airwise.flights GROUP BY dest ORDER BY count(*) DESC, dest
        """)
        return {
            "revision": REVISION,
            "origin": "MCO",
            "year": 2025,
            "flights": MANIFEST["flights"],
            "destinations": cur.fetchall(),
        }


def report(conn, route, *, baseline=False):
    with conn.cursor(row_factory=dict_row) as cur:
        if baseline and route == "ALL":
            cur.execute(BASELINE_ALL)
        elif baseline:
            cur.execute(BASELINE_ROUTE, (route,))
        else:
            cur.execute(BUCKETS, (route,))
        return encode({"revision": REVISION, "route": route, "buckets": cur.fetchall()})


def cache_key(route):
    return f"airwise:v2:{REVISION}:{route}"


def cached_report(cache, route, fetch):
    """Check Redis before borrowing a database connection."""
    key = cache_key(route)
    try:
        found = cache.get(key)
    except RedisError as exc:
        LOG.warning("Cache read failed (%s)", type(exc).__name__)
        return fetch(), "BYPASS"
    if found is not None:
        return found, "HIT"
    data = fetch()
    try:
        cache.setex(key, TTL, data)
    except RedisError as exc:
        LOG.warning("Cache write failed (%s)", type(exc).__name__)
        return data, "BYPASS"
    return data, "MISS"
