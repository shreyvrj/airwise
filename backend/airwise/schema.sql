CREATE SCHEMA IF NOT EXISTS airwise;

CREATE TABLE IF NOT EXISTS airwise.imports (
    revision text PRIMARY KEY,
    imported_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS airwise.flights (
    flight_date date NOT NULL CHECK (EXTRACT(year FROM flight_date) = 2025),
    carrier text NOT NULL,
    flight_number text NOT NULL,
    dest text NOT NULL CHECK (dest ~ '^[A-Z]{3}$' AND dest <> 'ALL'),
    city text NOT NULL,
    departure_min smallint NOT NULL CHECK (departure_min BETWEEN 0 AND 1439),
    arrival_delay integer,
    cancelled smallint NOT NULL CHECK (cancelled IN (0, 1)),
    diverted smallint NOT NULL CHECK (diverted IN (0, 1)),
    carrier_min integer NOT NULL CHECK (carrier_min >= 0),
    weather_min integer NOT NULL CHECK (weather_min >= 0),
    nas_min integer NOT NULL CHECK (nas_min >= 0),
    security_min integer NOT NULL CHECK (security_min >= 0),
    late_aircraft_min integer NOT NULL CHECK (late_aircraft_min >= 0),
    PRIMARY KEY (flight_date, carrier, flight_number, dest, departure_min),
    CHECK (cancelled + diverted <= 1),
    CHECK (cancelled + diverted = 1 OR arrival_delay IS NOT NULL),
    CHECK (carrier_min + weather_min + nas_min + security_min + late_aircraft_min =
        CASE WHEN arrival_delay >= 15 THEN arrival_delay ELSE 0 END)
);

CREATE INDEX IF NOT EXISTS flights_dest ON airwise.flights (dest);

-- Each scheduled flight belongs to exactly one outcome, including disruptions.
CREATE OR REPLACE VIEW airwise.outcomes AS
SELECT dest, carrier,
       EXTRACT(month FROM flight_date)::int AS month, departure_min / 60 AS hour,
       (cancelled = 0 AND diverted = 0 AND arrival_delay < 15)::int AS on_time,
       (cancelled = 0 AND diverted = 0 AND arrival_delay >= 15)::int AS late,
       cancelled, diverted, carrier_min, weather_min, nas_min, security_min, late_aircraft_min, arrival_delay
FROM airwise.flights;

-- One grouping set per destination plus a second for the airport-wide view.
-- Keeping sums, rather than precomputed percentages, makes further filtering exact.
CREATE MATERIALIZED VIEW IF NOT EXISTS airwise.buckets AS
SELECT COALESCE(dest, 'ALL') AS route, carrier, month, hour,
       count(*) AS flights, sum(on_time) AS on_time, sum(late) AS late,
       sum(cancelled) AS cancelled, sum(diverted) AS diverted,
       sum(carrier_min) AS carrier_min, sum(weather_min) AS weather_min,
       sum(nas_min) AS nas_min, sum(security_min) AS security_min,
       sum(late_aircraft_min) AS late_aircraft_min,
       count(*) FILTER (WHERE cancelled=0 AND diverted=0 AND arrival_delay < 30) AS under_30,
       count(*) FILTER (WHERE cancelled=0 AND diverted=0 AND arrival_delay < 60) AS under_60,
       count(*) FILTER (WHERE cancelled=0 AND diverted=0 AND arrival_delay < 120) AS under_120
FROM airwise.outcomes
GROUP BY GROUPING SETS ((dest, carrier, month, hour), (carrier, month, hour))
WITH NO DATA;

CREATE UNIQUE INDEX IF NOT EXISTS buckets_route ON airwise.buckets (route, carrier, month, hour);
