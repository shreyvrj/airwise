from unittest.mock import Mock

import pytest
from airwise.prepare import CAUSES, COLUMNS, normalize
from airwise.reports import TTL, cache_key, cached_report
from redis.exceptions import ConnectionError


def flight(**fields):
    return {
        "FlightDate": "2025-01-01",
        "Reporting_Airline": "DL",
        "Flight_Number_Reporting_Airline": "42",
        "Dest": "ATL",
        "DestCityName": "Atlanta, GA",
        "CRSDepTime": "0630",
        "ArrDelay": "-9.00",
        "Cancelled": "0.00",
        "Diverted": "0.00",
        **dict.fromkeys(CAUSES, ""),
        **fields,
    }


@pytest.mark.parametrize(
    ("time", "minute"), [("0000", 0), ("2400", 0), ("0630", 390), ("2359", 1439)]
)
def test_local_times_and_signed_delays(time, minute):
    row = dict(zip(COLUMNS, normalize(flight(CRSDepTime=time)), strict=True))
    assert row["departure_min"] == minute
    assert row["arrival_delay"] == -9


@pytest.mark.parametrize("field", ["Cancelled", "Diverted"])
def test_disrupted_arrival_is_missing(field):
    row = dict(zip(COLUMNS, normalize(flight(ArrDelay="", **{field: "1.00"})), strict=True))
    assert row["arrival_delay"] is None


@pytest.mark.parametrize(
    "fields", [{"CRSDepTime": "0860"}, {"CRSDepTime": "2401"}, {"ArrDelay": ""}]
)
def test_bad_row_stops_import(fields):
    with pytest.raises(ValueError):
        normalize(flight(**fields))


def test_cache_hit_skips_sql():
    cache = Mock()
    cache.get.return_value = b"cached"
    fetch = Mock()
    assert cached_report(cache, "JFK", fetch) == (b"cached", "HIT")
    fetch.assert_not_called()


def test_miss_caches_exact_result():
    cache = Mock()
    cache.get.return_value = None
    assert cached_report(cache, "JFK", lambda: b"fresh") == (b"fresh", "MISS")
    cache.setex.assert_called_once_with(cache_key("JFK"), TTL, b"fresh")


@pytest.mark.parametrize("operation", ["get", "setex"])
def test_redis_outage_preserves_result(operation):
    cache = Mock()
    cache.get.return_value = None
    getattr(cache, operation).side_effect = ConnectionError("offline")
    fetch = Mock(return_value=b"fresh")
    assert cached_report(cache, "JFK", fetch) == (b"fresh", "BYPASS")
    fetch.assert_called_once()
