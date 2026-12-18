"""
forwarder.py - sends LoRa readings to the KURU-KURU dashboard backend.

Runs on the Raspberry Pi next to lora_receiver.py. It watches the file that
lora_receiver.py writes (received_telemetry.jsonl) and POSTs every new reading
to /api/readings.

Usage (on the Pi):
    python3 forwarder.py                 # only forward NEW lines
    python3 forwarder.py --from-start    # also forward lines already in the file

Settings (environment variables, all optional):
    RPW_LOG      path of the log file   (default: received_telemetry.jsonl)
    RPW_URL      backend address        (default: http://127.0.0.1:5000/api/readings)
    RPW_API_KEY  must match app.py      (default: dev-key)

Install once:  pip3 install requests --break-system-packages
"""
import argparse
import json
import os
import time
from datetime import datetime

import requests

LOG_FILE = os.environ.get("RPW_LOG", "received_telemetry.jsonl")
URL = os.environ.get("RPW_URL", "http://127.0.0.1:5000/api/readings")
API_KEY = os.environ.get("RPW_API_KEY", "dev-key")


def now_iso():
    """Gateway receive time, ISO 8601 with the local UTC offset (+05:30 in Sri Lanka)."""
    return datetime.now().astimezone().isoformat(timespec="seconds")


def extract_payload(record):
    """The node's JSON may be the whole line, or nested under payload/data/message."""
    for key in ("payload", "data", "message"):
        inner = record.get(key)
        if isinstance(inner, dict):
            return inner
        if isinstance(inner, str):
            try:
                parsed = json.loads(inner)
                if isinstance(parsed, dict):
                    return parsed
            except json.JSONDecodeError:
                pass
    return record


def build_reading(record):
    p = extract_payload(record)
    if "node_id" not in p or "result" not in p:
        return None
    reading = {
        "node_id": p["node_id"],
        "result": p["result"],
        "timestamp": p.get("timestamp") or now_iso(),
    }
    if p.get("battery") is not None:      # battery is optional
        reading["battery"] = p["battery"]
    return reading


def post(reading):
    for attempt in range(1, 4):
        try:
            r = requests.post(URL, json=reading, headers={"X-API-Key": API_KEY}, timeout=5)
            print(r.status_code, reading["node_id"], r.text.strip()[:120])
            if r.status_code < 500:        # 200 saved, 4xx = bad data, do not retry
                return
        except requests.RequestException as e:
            print(f"Backend unreachable (attempt {attempt}/3): {e}")
        time.sleep(2)
    print("Gave up on:", reading)


def follow(path, from_start):
    while not os.path.exists(path):
        print("Waiting for", path)
        time.sleep(1)
    with open(path, "r", encoding="utf-8") as f:
        if not from_start:
            f.seek(0, os.SEEK_END)
        buffer = ""
        while True:
            chunk = f.readline()
            if not chunk:
                time.sleep(0.5)
                continue
            buffer += chunk
            if buffer.endswith("\n"):      # only handle complete lines
                yield buffer
                buffer = ""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--from-start", action="store_true", help="also send lines already in the file")
    args = ap.parse_args()

    print(f"Watching {LOG_FILE}  ->  {URL}")
    for line in follow(LOG_FILE, args.from_start):
        line = line.strip()
        if not line:
            continue
        try:
            record = json.loads(line)
        except json.JSONDecodeError:
            print("Skipped (not JSON):", line[:80])
            continue
        reading = build_reading(record)
        if reading is None:
            print("Skipped (no node_id/result):", line[:80])
            continue
        post(reading)


if __name__ == "__main__":
    main()