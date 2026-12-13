import json
from collections import Counter

import psycopg
import pytest
from airwise.db import DATABASE_URL, MANIFEST, REVISION, load
from airwise.main import app
from airwise.reports import TTL, cache_key, catalog, report
from airwise.snapshot import export
from fastapi.testclient import TestClient

pytestmark = pytest.mark.integration


@pytest.fixture(scope="module")
def db():
    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
        yield conn


def test_seed_is_idempotent(db):
    assert catalog(db)["revision"] == REVISION
    assert load(db) is False


def test_conservation_of_outcomes(db):
    rows = json.loads(report(db, "ALL"))["buckets"]
    counts = Counter()
    for row in rows:
        assert row["on_time"] + row["late"] + row["diverted"] + row["cancelled"] == row["flights"]
        assert (
            row["on_time"]
            <= row["under_30"]
            <= row["under_60"]
            <= row["under_120"]
            <= row["on_time"] + row["late"]
        )
        counts.update({key: value for key, value in row.items() if type(value) is int})
    assert counts["flights"] == MANIFEST["flights"]
    assert counts["on_time"] == 119215
    assert counts["late"] == 38735
    assert counts["cancelled"] == 1668
    assert counts["diverted"] == 430
    assert sum(v for k, v in counts.items() if k.endswith("_min")) == 2887223


def test_every_destination_matches_raw_aggregation(db):
    index = catalog(db)
    assert sum(d["flights"] for d in index["destinations"]) == index["flights"]
    assert len(index["destinations"]) == 92
    for code in ["ALL", *(d["code"] for d in index["destinations"])]:
        assert report(db, code) == report(db, code, baseline=True), code


def test_thresholds_against_raw_data(db):
    totals = db.execute("""
        SELECT count(*) FILTER (WHERE arrival_delay<15),
               count(*) FILTER (WHERE arrival_delay<30),
               count(*) FILTER (WHERE arrival_delay<60),
               count(*) FILTER (WHERE arrival_delay<120)
        FROM airwise.flights WHERE diverted=0 AND cancelled=0
    """).fetchone()
    rows = json.loads(report(db, "ALL"))["buckets"]
    keys = ("on_time", "under_30", "under_60", "under_120")
    assert totals == tuple(sum(r[key] for r in rows) for key in keys)


def test_live_and_static_reports_are_identical(db, tmp_path):
    export(db, tmp_path)
    with TestClient(app) as client:
        assert client.get("/api/health").json()["status"] == "ok"
        assert client.get("/api/catalog.json").json() == json.loads(
            (tmp_path / "catalog.json").read_bytes()
        )
        assert client.get("/api/routes/ZZZ.json").status_code == 404
        for file in (tmp_path / "routes").glob("*.json"):
            response = client.get("/api/routes/" + file.name)
            assert response.status_code == 200
            assert response.content == file.read_bytes()
        hit = client.get("/api/routes/ATL.json")
        assert hit.headers["x-cache"] == "HIT"
        assert 0 < app.state.cache.ttl(cache_key("ATL")) <= TTL
