#!/usr/bin/env python3
"""
analyse.py - packet success / failure counts for one LoRa range test.

Usage:   python3 analyse.py [total_packets_sent] [log_file] [crc_file] [node_id]
Defaults: 1000 packets, received_telemetry.jsonl, crc_errors.log, NODE-01
Example: python3 analyse.py
         python3 analyse.py 1000 received_telemetry.jsonl crc_errors.log NODE-01
NODE-01 and NODE-1 are treated as the same node.

If the board was restarted during the session, the log holds several runs
(the sequence number starts again from 1). Only the LAST run is analysed, so
old or aborted runs do not disturb the result.
"""
import json
import re
import sys
from datetime import datetime

total = int(sys.argv[1]) if len(sys.argv) > 1 else 1000
log_file = sys.argv[2] if len(sys.argv) > 2 else "received_telemetry.jsonl"
crc_file = sys.argv[3] if len(sys.argv) > 3 else "crc_errors.log"
node = sys.argv[4] if len(sys.argv) > 4 else "NODE-01"


def node_num(name):
    """NODE-01 and NODE-1 both give 1."""
    m = re.search(r"(\d+)\s*$", str(name))
    return int(m.group(1)) if m else None


def parse_time(text):
    try:
        return datetime.fromisoformat(str(text).strip())
    except ValueError:
        return None


wanted = node_num(node)

# ---- read the packets in the order they arrived, and split them into runs ----
runs = []            # each run: list of (seq, rssi, snr, time)
last_seq = None
try:
    with open(log_file, encoding="utf-8") as f:
        for line in f:
            try:
                rec = json.loads(line)
                pkt = json.loads(rec["raw"])
            except (ValueError, KeyError):
                continue
            if node_num(pkt.get("node_id", "")) != wanted or "seq" not in pkt:
                continue
            seq = pkt["seq"]
            if last_seq is None or seq < last_seq:      # sequence went back: board was restarted
                runs.append([])
            runs[-1].append((seq, rec["rssi"], rec["snr"], parse_time(rec.get("time"))))
            last_seq = seq
except OSError:
    sys.exit(f"Cannot open {log_file}")

if not runs:
    sys.exit(f"No numbered packets from {node} found in {log_file}.")

run = runs[-1]
prev_end = None
if len(runs) > 1:
    times = [t for (_, _, _, t) in runs[-2] if t]
    prev_end = max(times) if times else None
run_times = [t for (_, _, _, t) in run if t]
run_end = max(run_times) if run_times else None

# ---- corrupted packets (CRC errors) that belong to this run ----
crc = 0
try:
    with open(crc_file) as f:
        for line in f:
            if not line.strip():
                continue
            t = parse_time(line)
            if t is None or run_end is None or len(runs) == 1 and prev_end is None:
                crc += 1                                  # no usable time: count all
            elif (prev_end is None or t > prev_end) and t <= run_end:
                crc += 1
except OSError:
    crc = 0

seen = {}
for seq, _, _, _ in run:
    seen[seq] = seen.get(seq, 0) + 1
heard = sorted(s for s in seen if 1 <= s <= total)
received = len(heard)
failed = total - received
duplicates = sum(n - 1 for n in seen.values())
lost = [s for s in range(1, total + 1) if s not in seen]
rssi = [r for (_, r, _, _) in run]
snr = [s for (_, _, s, _) in run]
highest = max(seen)

print("=" * 52)
print(f" Run analysed        : last of {len(runs)} run(s) in the log")
print(f" Node                : {node}")
print("=" * 52)
print(f" Packets transmitted : {total}")
print(f" Successful (received): {received}")
print(f" Failed (not received): {failed}")
print(f" Success rate (PDR)  : {100.0 * received / total:.1f} %")
print(f" Failure rate        : {100.0 * failed / total:.1f} %")
print(f" Corrupted (CRC)     : {crc}   (heard but rejected; they are part of the failed packets)")
print(f" Duplicates          : {duplicates}")
print(f" Highest sequence    : {highest}")
print(f" Average RSSI        : {sum(rssi) / len(rssi):.1f} dBm  (min {min(rssi)}, max {max(rssi)})")
print(f" Average SNR         : {sum(snr) / len(snr):.1f} dB")
print("-" * 52)
print(f" Not received: {len(lost)}  {lost[:25]}{' ...' if len(lost) > 25 else ''}")
if len(runs) > 1:
    print(f" Note: {len(runs) - 1} earlier run(s) in the log were ignored.")
if highest < total:
    print(f" WARNING: the highest sequence heard is {highest}, below {total}.")
    print("          If the test is still running or stopped early, this result is not final.")