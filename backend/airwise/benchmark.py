"""Compare three ways to serve the same bytes, without HTTP or browser time."""

import argparse
import math
import statistics
from time import perf_counter_ns

import psycopg

from .db import DATABASE_URL
from .reports import (
    BASELINE_ALL,
    BASELINE_ROUTE,
    BUCKETS,
    cache_client,
    cached_report,
    catalog,
    report,
)


def measure(fn, expected, runs):
    times = []
    for _ in range(runs):
        start = perf_counter_ns()
        result = fn()
        times.append((perf_counter_ns() - start) / 1e6)
        if result != expected:
            raise ValueError("Response differs from baseline")
    return statistics.median(times), sorted(times)[math.ceil(runs * 0.95) - 1]


def bench(conn, cache, route, runs):
    def raw():
        return report(conn, route, baseline=True)

    def optimized():
        return report(conn, route)

    def warm():
        data, status = cached_report(cache, route, optimized)
        if status != "HIT":
            raise RuntimeError(f"Expected cache hit, got {status}")
        return data

    expected = raw()
    optimized()
    cached_report(cache, route, optimized)
    warm()
    for name, fn in (("raw SQL", raw), ("rollup", optimized), ("Redis", warm)):
        median, p95 = measure(fn, expected, runs)
        print(
            f"{route:4} {name:8} {len(expected):8,} bytes   p50 {median:8.3f} ms   p95 {p95:8.3f} ms"
        )


def explain(conn, route):
    sql = BASELINE_ALL if route == "ALL" else BASELINE_ROUTE
    for query, args in [(sql, () if route == "ALL" else (route,)), (BUCKETS, (route,))]:
        for (line,) in conn.execute("EXPLAIN (ANALYZE, BUFFERS, COSTS OFF) " + query, args):
            print(line)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--runs", type=int, default=50)
    parser.add_argument(
        "--explain", action="store_true", help="Print actual PostgreSQL query plans"
    )
    args = parser.parse_args()
    if args.runs < 1:
        parser.error("--runs must be positive")
    with psycopg.connect(DATABASE_URL, autocommit=True) as conn, cache_client() as cache:
        catalog(conn)
        for route in ["ALL", "ATL", "JFK"]:
            bench(conn, cache, route, args.runs)
            if args.explain:
                explain(conn, route)
