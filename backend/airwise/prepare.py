"""Rebuild the compact Orlando extract from the original monthly BTS archives."""

import csv
import gzip
import hashlib
import io
import json
import shutil
import urllib.request
import zipfile
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "data"
BASE_URL = "https://transtats.bts.gov/PREZIP/"
COLUMNS = (
    "flight_date",
    "carrier",
    "flight_number",
    "dest",
    "city",
    "departure_min",
    "arrival_delay",
    "cancelled",
    "diverted",
    "carrier_min",
    "weather_min",
    "nas_min",
    "security_min",
    "late_aircraft_min",
)
CAUSES = ("CarrierDelay", "WeatherDelay", "NASDelay", "SecurityDelay", "LateAircraftDelay")


def normalize(row):
    """Store signed arrival delays. A missing arrival is different from a zero delay."""
    hhmm = int(row["CRSDepTime"])
    hour, minute = divmod(hhmm, 100)
    if hhmm == 2400:
        hour = 0
    if not (0 <= hour <= 23 and 0 <= minute <= 59):
        raise ValueError(f"Invalid departure time {hhmm}")
    cancelled = int(float(row["Cancelled"]))
    diverted = int(float(row["Diverted"]))
    delay = int(float(row["ArrDelay"])) if row["ArrDelay"] else None
    if not (cancelled or diverted) and delay is None:
        raise ValueError(f"Missing arrival delay at {row['FlightDate']}")
    return (
        row["FlightDate"],
        row["Reporting_Airline"],
        row["Flight_Number_Reporting_Airline"],
        row["Dest"],
        row["DestCityName"],
        hour * 60 + minute,
        delay,
        cancelled,
        diverted,
        *(int(float(row[k] or 0)) for k in CAUSES),
    )


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def archive(month):
    name = f"On_Time_Reporting_Carrier_On_Time_Performance_1987_present_2025_{month}.zip"
    path = DATA / "raw" / name
    if not path.exists():
        path.parent.mkdir(exist_ok=True, parents=True)
        tmp = path.with_suffix(".part")
        with urllib.request.urlopen(BASE_URL + name, timeout=120) as src, tmp.open("wb") as out:
            shutil.copyfileobj(src, out)
        tmp.replace(path)
    return path


def extract_month(path, writer):
    scanned = kept = 0
    with zipfile.ZipFile(path) as zf:
        (member,) = [name for name in zf.namelist() if name.lower().endswith(".csv")]
        with zf.open(member) as src:
            header = next(csv.reader([next(src).decode("utf-8-sig")]))
            origin = header.index("Origin")
            # BTS writes one flight per line. Skip decoding unrelated records, then
            # check the actual origin column (MCO may also be the destination).
            for line in src:
                if not line.strip():
                    continue
                scanned += 1
                if b"MCO" not in line:
                    continue
                values = next(csv.reader([line.decode("utf-8")]))
                if values[origin] != "MCO":
                    continue
                writer.writerow(normalize(dict(zip(header, values, strict=True))))
                kept += 1
    if not kept:
        raise ValueError(f"No Orlando flights in {path}")
    return {"file": path.name, "sha256": digest(path), "scanned": scanned, "kept": kept}


def main():
    months = []
    DATA.mkdir(exist_ok=True)
    output = DATA / "mco-2025.csv.gz"
    tmp = output.with_suffix(".part")
    with (
        tmp.open("wb") as file,
        gzip.GzipFile(filename="", mode="wb", fileobj=file, mtime=0, compresslevel=9) as gz,
        io.TextIOWrapper(gz, encoding="utf-8", newline="") as text,
    ):
        writer = csv.writer(text, lineterminator="\n")
        writer.writerow(COLUMNS)
        for month in range(1, 13):
            stats = extract_month(archive(month), writer)
            months.append(stats)
            print(f"{month:02}: {stats['kept']:,} of {stats['scanned']:,}", flush=True)
    report = {
        "source": BASE_URL,
        "archives": months,
        "sha256": digest(tmp),
        "scanned": sum(m["scanned"] for m in months),
        "flights": sum(m["kept"] for m in months),
    }
    tmp.replace(output)
    (DATA / "manifest.json").write_text(json.dumps(report, indent=2) + "\n")
    print(f"Kept {report['flights']:,} of {report['scanned']:,} records")


if __name__ == "__main__":
    main()
