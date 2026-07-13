#!/usr/bin/env python3
"""Audit postcard CSV files and optionally compare GUIDs with Supabase.

The scanner uses only Python's standard library. It never writes to Supabase.
When --compare-supabase is enabled it performs read-only REST requests for GUIDs.
"""

from __future__ import annotations

import argparse
import codecs
import csv
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path
from typing import Any


DIRECTORY_COUNTRY_CODES = {
    "brazil": "BR",
    "egypt": "EG",
    "greece": "GR",
    "hong_kong": "HK",
    "iceland": "IS",
    "indonesia": "ID",
    "japan": "JP",
    "malaysia": "MY",
    "singapore": "SG",
    "south_korea": "KR",
    "taiwan": "TW",
    "thailand": "TH",
    "uk": "GB",
    "vietnam": "VN",
}

REQUIRED_HEADERS = {"guid", "name", "latitude", "longitude", "image_url"}
CONTROL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
MOJIBAKE_MARKERS = ("Ãƒ", "Ã‚", "â€™", "â€œ", "â€", "ðŸ", "ï¿½")
SAMPLE_LIMIT = 8


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv-dir", default="postcards", help="Root containing country folders")
    parser.add_argument(
        "--countries",
        help="Comma-separated country codes to scan (default: every portals.csv)",
    )
    parser.add_argument(
        "--compare-supabase",
        action="store_true",
        help="Read GUIDs from Supabase and report CSV-only/DB-only records",
    )
    parser.add_argument("--env-file", default=".env.local", help="Environment file for Supabase compare")
    parser.add_argument("--summary", action="store_true", help="Print a compact table instead of JSON")
    return parser.parse_args()


def selected_countries(value: str | None) -> set[str] | None:
    if not value:
        return None
    return {part.strip().upper() for part in value.split(",") if part.strip()}


def find_csv_files(root: Path, selected: set[str] | None) -> list[tuple[str, Path]]:
    files: list[tuple[str, Path]] = []
    for path in root.rglob("portals.csv"):
        code = DIRECTORY_COUNTRY_CODES.get(path.parent.name.lower())
        if not code or (selected is not None and code not in selected):
            continue
        files.append((code, path))
    return sorted(files, key=lambda item: item[0])


def load_env(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        match = re.match(r"^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$", line)
        if not match or line.lstrip().startswith("#"):
            continue
        value = match.group(2)
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {'"', "'"}:
            value = value[1:-1]
        values[match.group(1)] = value
    return values


def validate_utf8(path: Path) -> dict[str, Any]:
    decoder = codecs.getincrementaldecoder("utf-8-sig")("strict")
    offset = 0
    try:
        with path.open("rb") as handle:
            while chunk := handle.read(1024 * 1024):
                decoder.decode(chunk)
                offset += len(chunk)
            decoder.decode(b"", final=True)
        return {"valid": True, "error": None}
    except UnicodeDecodeError as error:
        return {
            "valid": False,
            "error": f"invalid UTF-8 near byte {offset + error.start}: {error.reason}",
        }


def add_sample(samples: dict[str, list[dict[str, Any]]], issue: str, sample: dict[str, Any]) -> None:
    bucket = samples.setdefault(issue, [])
    if len(bucket) < SAMPLE_LIMIT:
        bucket.append(sample)


def parse_coordinate(value: str | None) -> float | None:
    try:
        number = float(value or "")
    except ValueError:
        return None
    return number if math.isfinite(number) else None


def audit_csv(country: str, path: Path, retain_guids: bool) -> tuple[dict[str, Any], list[tuple[int, str]]]:
    utf8 = validate_utf8(path)
    counters: Counter[str] = Counter()
    samples: dict[str, list[dict[str, Any]]] = {}
    seen: set[str] = set()
    ordered_valid_guids: list[tuple[int, str]] = []
    row_count = 0
    min_lat = math.inf
    max_lat = -math.inf
    min_lon = math.inf
    max_lon = -math.inf

    with path.open("r", encoding="utf-8-sig", errors="replace", newline="") as handle:
        reader = csv.DictReader(handle)
        headers = [header.strip() if header else "" for header in (reader.fieldnames or [])]
        missing_headers = sorted(REQUIRED_HEADERS - set(headers))
        if reader.fieldnames:
            reader.fieldnames = headers

        for row in reader:
            row_count += 1
            line = reader.line_num
            guid = (row.get("guid") or "").strip()
            name = row.get("name") or ""
            image_url = (row.get("image_url") or "").strip()
            raw_country = (row.get("country_code") or "").strip().upper()
            latitude = parse_coordinate(row.get("latitude"))
            longitude = parse_coordinate(row.get("longitude"))
            valid_for_export = True

            if None in row:
                counters["extra_columns"] += 1
                add_sample(samples, "extra_columns", {"line": line, "values": row[None][:3]})

            if not guid:
                counters["missing_guid"] += 1
                valid_for_export = False
                add_sample(samples, "missing_guid", {"line": line})
            elif guid in seen:
                counters["duplicate_guid"] += 1
                valid_for_export = False
                add_sample(samples, "duplicate_guid", {"line": line, "guid": guid})
            else:
                seen.add(guid)

            if not name.strip():
                counters["missing_name"] += 1
                valid_for_export = False
                add_sample(samples, "missing_name", {"line": line, "guid": guid})

            if latitude is None or longitude is None:
                counters["invalid_coordinate"] += 1
                valid_for_export = False
                add_sample(
                    samples,
                    "invalid_coordinate",
                    {"line": line, "guid": guid, "latitude": row.get("latitude"), "longitude": row.get("longitude")},
                )
            elif not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
                counters["out_of_range_coordinate"] += 1
                valid_for_export = False
                add_sample(
                    samples,
                    "out_of_range_coordinate",
                    {"line": line, "guid": guid, "latitude": latitude, "longitude": longitude},
                )
            else:
                min_lat = min(min_lat, latitude)
                max_lat = max(max_lat, latitude)
                min_lon = min(min_lon, longitude)
                max_lon = max(max_lon, longitude)

            if not image_url:
                counters["missing_image_url"] += 1
                add_sample(samples, "missing_image_url", {"line": line, "guid": guid})
            elif not image_url.startswith(("https://", "http://")):
                counters["invalid_image_url"] += 1
                add_sample(samples, "invalid_image_url", {"line": line, "guid": guid, "value": image_url[:120]})

            if not raw_country:
                counters["inferred_country_code"] += 1
            elif raw_country != country:
                counters["country_code_mismatch"] += 1
                valid_for_export = False
                add_sample(
                    samples,
                    "country_code_mismatch",
                    {"line": line, "guid": guid, "expected": country, "actual": raw_country},
                )

            for field, value in row.items():
                if field is None or not isinstance(value, str):
                    continue
                if "\ufffd" in value:
                    counters["replacement_character_fields"] += 1
                    add_sample(samples, "replacement_character_fields", {"line": line, "guid": guid, "field": field})
                if "\x00" in value:
                    counters["nul_character_fields"] += 1
                    add_sample(samples, "nul_character_fields", {"line": line, "guid": guid, "field": field})
                if CONTROL_RE.search(value):
                    counters["control_character_fields"] += 1
                    add_sample(samples, "control_character_fields", {"line": line, "guid": guid, "field": field})
                if any(marker in value for marker in MOJIBAKE_MARKERS):
                    counters["possible_mojibake_fields"] += 1
                    add_sample(
                        samples,
                        "possible_mojibake_fields",
                        {"line": line, "guid": guid, "field": field, "value": value[:120]},
                    )

            if valid_for_export and guid and (raw_country in {"", country}):
                ordered_valid_guids.append((line, guid))

            if row_count % 100_000 == 0:
                print(f"  [{country}] scanned {row_count:,} rows", file=sys.stderr, flush=True)

    result = {
        "country": country,
        "path": str(path.resolve()),
        "bytes": path.stat().st_size,
        "utf8": utf8,
        "headers": headers,
        "missing_headers": missing_headers,
        "rows": row_count,
        "unique_guids": len(seen),
        "valid_export_guids": len(ordered_valid_guids),
        "issues": dict(sorted(counters.items())),
        "samples": samples,
        "bounds": None
        if min_lat == math.inf
        else {"min_lat": min_lat, "max_lat": max_lat, "min_lon": min_lon, "max_lon": max_lon},
    }
    return result, ordered_valid_guids if retain_guids else []


def fetch_supabase_guids(base_url: str, service_key: str, country: str) -> set[str]:
    def request_rows(
        params: list[tuple[str, str]], include_count: bool = False
    ) -> tuple[list[dict[str, Any]], dict[str, str]]:
        url = f"{base_url.rstrip('/')}/rest/v1/postcards?{urllib.parse.urlencode(params)}"
        request = urllib.request.Request(
            url,
            headers={
                "apikey": service_key,
                "Authorization": f"Bearer {service_key}",
                "Accept": "application/json",
                **({"Prefer": "count=exact"} if include_count else {}),
            },
        )
        rows = None
        response_headers: dict[str, str] = {}
        for attempt in range(5):
            try:
                with urllib.request.urlopen(request, timeout=60) as response:
                    rows = json.load(response)
                    response_headers = dict(response.headers.items())
                break
            except urllib.error.HTTPError as error:
                if error.code not in {429, 500, 502, 503, 504} or attempt == 4:
                    raise
            except urllib.error.URLError:
                if attempt == 4:
                    raise
            delay = 2**attempt
            print(
                f"  [{country}] transient Supabase error; retrying in {delay}s",
                file=sys.stderr,
                flush=True,
            )
            time.sleep(delay)
        if rows is None:
            raise RuntimeError(f"Supabase request failed without a response for {country}")
        return rows, response_headers

    count_params = [
        ("select", "guid"),
        ("country_code", f"eq.{country}"),
        ("limit", "1"),
    ]
    _, first_headers = request_rows(count_params, include_count=True)
    content_range = next(
        (value for key, value in first_headers.items() if key.lower() == "content-range"),
        "",
    )
    match = re.search(r"/(\d+)$", content_range)
    if not match:
        raise RuntimeError(f"Supabase did not return an exact count for {country}: {content_range!r}")
    total = int(match.group(1))
    if total > 100_000:
        raise RuntimeError(
            f"Exact GUID comparison for {country} would require an expensive large-table query "
            f"({total:,} rows). Use the count/format audit or add a (country_code, guid) index first."
        )

    result: set[str] = set()
    last_guid = ""
    while True:
        params = [
            ("select", "guid"),
            ("country_code", f"eq.{country}"),
            ("order", "guid.asc"),
            ("limit", "1000"),
        ]
        if last_guid:
            params.append(("guid", f"gt.{last_guid}"))
        rows, _ = request_rows(params)
        if not rows:
            break
        page_guids = [str(row["guid"]) for row in rows]
        result.update(page_guids)
        if page_guids[-1] == last_guid:
            raise RuntimeError(f"Supabase pagination stopped advancing for {country}")
        last_guid = page_guids[-1]
        if len(result) % 10_000 == 0:
            print(f"  [{country}] fetched {len(result):,}/{total:,} GUIDs", file=sys.stderr, flush=True)
        if len(rows) < 1000:
            break
    if len(result) != total:
        raise RuntimeError(
            f"Supabase exact count is {total:,}, but pagination returned {len(result):,} unique GUIDs"
        )
    return result


def consecutive_ranges(rows: list[int]) -> list[dict[str, int]]:
    if not rows:
        return []
    ranges: list[dict[str, int]] = []
    start = previous = rows[0]
    for value in rows[1:]:
        if value == previous + 1:
            previous = value
            continue
        ranges.append({"start_line": start, "end_line": previous, "count": previous - start + 1})
        start = previous = value
    ranges.append({"start_line": start, "end_line": previous, "count": previous - start + 1})
    return sorted(ranges, key=lambda item: item["count"], reverse=True)


def compare_with_supabase(
    result: dict[str, Any], ordered_guids: list[tuple[int, str]], base_url: str, service_key: str
) -> None:
    country = result["country"]
    db_guids = fetch_supabase_guids(base_url, service_key, country)
    csv_guid_set = {guid for _, guid in ordered_guids}
    csv_only = [(line, guid) for line, guid in ordered_guids if guid not in db_guids]
    db_only = sorted(db_guids - csv_guid_set)
    result["supabase"] = {
        "guid_count": len(db_guids),
        "csv_only_count": len(csv_only),
        "db_only_count": len(db_only),
        "csv_only_samples": [{"line": line, "guid": guid} for line, guid in csv_only[:SAMPLE_LIMIT]],
        "db_only_samples": db_only[:SAMPLE_LIMIT],
        "largest_csv_only_line_ranges": consecutive_ranges([line for line, _ in csv_only])[:20],
    }


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="backslashreplace")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8", errors="backslashreplace")
    args = parse_args()
    selected = selected_countries(args.countries)
    files = find_csv_files(Path(args.csv_dir), selected)
    if not files:
        print("No matching portals.csv files found", file=sys.stderr)
        return 2

    base_url = service_key = ""
    if args.compare_supabase:
        env = load_env(Path(args.env_file))
        base_url = env.get("SUPABASE_URL") or env.get("NEXT_PUBLIC_SUPABASE_URL", "")
        service_key = env.get("SUPABASE_SERVICE_ROLE_KEY", "")
        if not base_url or not service_key:
            print("Supabase URL/service role key missing from env file", file=sys.stderr)
            return 2

    results: list[dict[str, Any]] = []
    for country, path in files:
        print(f"Auditing {country}: {path}", file=sys.stderr, flush=True)
        result, ordered_guids = audit_csv(country, path, args.compare_supabase)
        if args.compare_supabase:
            compare_with_supabase(result, ordered_guids, base_url, service_key)
        results.append(result)

    if args.summary:
        print("country\trows\tunique\tvalid\tutf8\tissues")
        for result in results:
            issues = ", ".join(f"{key}={value}" for key, value in result["issues"].items()) or "none"
            print(
                f'{result["country"]}\t{result["rows"]}\t{result["unique_guids"]}\t'
                f'{result["valid_export_guids"]}\t{result["utf8"]["valid"]}\t{issues}'
            )
    else:
        print(json.dumps({"files": results}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
