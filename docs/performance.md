# Flight report benchmarks

Airwise answers the same question at two scales. The default view covers every flight out of Orlando. A route like JFK covers only a few thousand. The difference matters when deciding which work to do at import time.

## Reproduce the run

With the local stack running, use either command.

```sh
docker compose exec app python -m airwise.benchmark --runs 100 --explain
# Native development environment
make benchmark
```

The [benchmark](../backend/airwise/benchmark.py) warms each path and takes 100 sequential measurements on an open connection. It checks that every response matches the raw query byte for byte. It also checks that each timed Redis lookup was a hit. The median is p50. The 95th sorted measurement is p95.

| Report | JSON bytes | Raw SQL p50 / p95 | Indexed summary p50 / p95 | Redis hit p50 / p95 |
| --- | ---: | ---: | ---: | ---: |
| All destinations | 392,356 | 52.142 / 56.101 ms | 5.468 / 7.060 ms | 0.107 / 0.233 ms |
| Atlanta (ATL) | 109,942 | 9.039 / 10.510 ms | 1.614 / 2.837 ms | 0.052 / 0.076 ms |
| New York (JFK) | 57,256 | 5.834 / 7.379 ms | 0.875 / 1.540 ms | 0.039 / 0.060 ms |

The SQL paths include fetching rows and serializing JSON in Python. Redis returns already serialized bytes. The timer excludes connection setup, HTTP, compression and browser work. The run used Python 3.14, PostgreSQL 17.12 over a local Unix socket and Redis 7.4.12 on loopback. These results describe a warm, single-client workload on one Linux machine. They say little about throughput under concurrent traffic.

## Where the time went

The [raw query](../backend/airwise/reports.py) already has a destination index. It still has to classify every matching arrival and sum delay minutes each time. Separating filtered and unfiltered SQL lets PostgreSQL choose an index scan for JFK and a parallel sequential scan for all destinations. This also avoids a generic prepared plan for a catch-all optional filter.

The [materialized view](../backend/airwise/schema.sql) produces 14,886 rows using two grouping sets. An index on `(route, carrier, month, hour)` selects the relevant subset. A query needs only 1,686 summary rows for the airport and 252 for JFK.

| Observation from EXPLAIN ANALYZE | Raw flights | Indexed summary |
| --- | ---: | ---: |
| Airport-wide input rows | 160,048 | 1,686 |
| Airport-wide shared buffer hits | 1,824 | 39 |
| JFK input rows | 5,009 | 252 |
| JFK shared buffer hits | 459 | 159 |

The raw plan includes a hash aggregate and a sort. The optimized plan uses a bitmap index scan on `buckets_route`, a heap scan and a sort. PostgreSQL can choose a different plan as table statistics and settings change.

The tradeoff is more work at import time. Storing additive counts also limits what filters the browser can apply. A weekday filter, for example, would require adding the weekday to the grouping keys and rebuilding the summary.

## Why cache a report per destination?

A year of immutable data has a small set of possible destinations. Keeping one key per route plus `ALL` bounds the number of cached reports per revision to 93. Caching every month, hour and airline combination would duplicate work and create many rarely used keys.

Each key contains the report format version and a digest of the extract. A new extract uses a new namespace. Older keys expire after one hour. A `GET` or `SETEX` failure falls back to the SQL result. The live endpoint reports `X-Cache` and `Server-Timing` headers.

```sh
curl -sS -D - -o /dev/null http://127.0.0.1:8134/api/routes/JFK.json
```

A static site could serve the whole fixed dataset, which is how the public demo works. The live service is useful for refreshing the data, inspecting execution plans and testing the effect of caching.
