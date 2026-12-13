# Airwise

**Is it worth getting up early for a flight out of Orlando?** Airwise lets you compare arrival times, cancellations and delays across 160,048 scheduled flights from Orlando International Airport in 2025.

[Explore the dashboard](https://shreyvrj.github.io/airwise/) · [Compare morning and evening flights to JFK](https://shreyvrj.github.io/airwise/?dest=JFK&view=compare&a_dest=JFK&a_time=early&b_dest=JFK&b_time=evening) · [Read the benchmarks](docs/performance.md)

[![Airwise showing Orlando departures by hour and airline](docs/overview.png)](https://shreyvrj.github.io/airwise/)

## Try it on one route

Of the 1,260 flights to JFK scheduled before 8 a.m., **91.7%** arrived on time. For the 1,234 scheduled from 5 p.m. to just before 9 p.m., the figure was **51.4%**. Give both groups an hour of leeway in Compare and the rates rise to 97.1% and 72.9%.

Select **JFK** on the map, then filter by airline and month to see how much the comparison changes. Select the code again to clear the route or search all 92 airports in the Destination menu. Every view has a shareable URL. The overview also exports the selected counts and delay minutes as CSV.

## Run the full application

```sh
git clone https://github.com/shreyvrj/airwise.git
cd airwise
docker compose up --build
```

Open [the dashboard](http://127.0.0.1:8134/) or [the API documentation](http://127.0.0.1:8134/docs). The first start loads the included 1.1 MB flight extract. PostgreSQL and Redis stay on the Compose network. Stop the stack with `docker compose down`.

## How it works

1. **Python** streams the 12 monthly [Bureau of Transportation Statistics archives](https://transtats.bts.gov/PREZIP/). The importer scanned 7,001,619 records, kept MCO departures and wrote a [manifest](data/manifest.json) with counts and SHA-256 checksums.
2. **PostgreSQL** validates the extract during `COPY`. A [materialized view](backend/airwise/schema.sql) groups the data by destination, carrier, month and scheduled departure hour. The same query builds an airport-wide summary. Summing counts keeps the rates weighted correctly.
3. **FastAPI and Redis** serve one JSON report per destination. A cache hit avoids a database connection. A miss reads the indexed summary and caches the serialized response for an hour. If Redis is down, the API reads PostgreSQL directly.
4. **React and TypeScript** use the selected report to recalculate charts, airline rankings and side-by-side comparisons locally. Changing the hour or month requires no additional request.

The [Pages demo](https://shreyvrj.github.io/airwise/) serves static exports of those reports. An integration test compares each exported route byte for byte with its API response. Running locally also gives you the live API, Redis and the query benchmark.

## Measurements

For the airport-wide report, median generation time fell from **52.14 ms to 5.47 ms** after moving the aggregation into an indexed materialized view. Retrieving the prepared JSON from Redis took **0.11 ms** at the median. These local timings exclude HTTP, compression and rendering. [See the method, p95 results and query plans.](docs/performance.md)

## Reading the charts

- An on-time flight reached its destination gate less than 15 minutes late. All scheduled flights count in the denominator. Canceled and diverted flights stay separate from late arrivals.
- Average delay covers only flights that arrived at least 15 minutes late. Delay causes split minutes, so a flight can contribute to several categories.
- Times are scheduled departures in Orlando local time. Airline names refer to operating carriers. Highlights require at least 30 flights, and the chart leaves gaps where there were no flights.
- These are historical comparisons. Routes, seasonal schedules and airline mix can all affect the result.

Source data comes from the [BTS Reporting Carrier On-Time Performance table](https://transtats.bts.gov/TableInfo.asp?QO_fu146_anzr=b0-gvzr&V0s1_b0yB=D&gnoyr_VQ=FGJ). See the [field definitions](https://transtats.bts.gov/Fields.asp?gnoyr_VQ=FGJ) for the original variables.

The route map uses [Natural Earth](https://www.naturalearthdata.com/) boundaries and [OurAirports](https://ourairports.com/data/) coordinates. Curves are schematic connections between airports.

## Development and tests

For a native setup, use Python 3.14, Node 22.12+ and Make with a dedicated PostgreSQL 17 database and Redis 7.4. Set `DATABASE_URL` and `REDIS_URL` to the two local services. The database role needs permission to create the `airwise` schema.

```sh
python3 -m venv .venv
source .venv/bin/activate
make install
(cd web && npx playwright install chromium)
make check
make serve
```

`make check` seeds PostgreSQL, builds the frontend, exports the demo and runs pytest, Ruff, Prettier and Playwright. To test the live server separately, run `BASE_URL=http://127.0.0.1:8134/ npm --prefix web test` with the server running. For frontend development, `npm --prefix web run dev` proxies API requests to port 8134.

| Command | Purpose |
| --- | --- |
| `make prepare` | Rebuild the extract from the original 2025 archives, about 339 MiB of downloads. Cached ZIPs live in `data/raw/`. |
| `make seed` | Check the extract checksum and load a new revision in one transaction. Repeated runs skip an unchanged revision. |
| `make benchmark` | Run 100 iterations per case, check identical output and print execution plans. |
| `make demo` | Build the static site in `web/dist/`, including the catalog and all 93 reports. |

The browser tests cover filters, route comparisons, exports, shared links, keyboard navigation, small samples, responsive layouts and automated accessibility checks. [Third-party notices](web/public/third-party-notices.txt) cover the bundled fonts and web libraries.
