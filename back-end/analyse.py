#!/usr/bin/env python3
"""
analyse.py - packet delivery results for one LoRa range test.

Usage:   python3 analyse.py [total_packets_sent] [log_file] [crc_file] [node_id]
Defaults: 1000 packets, received_telemetry.jsonl, crc_errors.log, NODE-01
Example: python3 analyse.py
         python3 analyse.py 1000 received_telemetry.jsonl crc_errors.log NODE-01
NODE-01 and NODE-1 are treated as the same node.

Run it in the folder where loragateway.py was started. Delete (or rename)
received_telemetry.jsonl and crc_errors.log before every new test.
"""
import json
import re
import sys

total = int(sys.argv[1]) if len(sys.argv) > 1 else 1000
log_file = sys.argv[2] if len(sys.argv) > 2 else "received_telemetry.jsonl"
crc_file = sys.argv[3] if len(sys.argv) > 3 else "crc_errors.log"
node = sys.argv[4] if len(sys.argv) > 4 else "NODE-01"


def node_num(name):
    """NODE-01 and NODE-1 both give 1."""
    m = re.search(r"(\d+)\s*$", str(name))
    return int(m.group(1)) if m else None


wanted = node_num(node)

seen = {}                     # seq -> number of times heard
rssi, snr = [], []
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
            seen[pkt["seq"]] = seen.get(pkt["seq"], 0) + 1
            rssi.append(rec["rssi"])
            snr.append(rec["snr"])
except OSError:
    sys.exit(f"Cannot open {log_file}")

try:
    with open(crc_file) as f:
        crc = sum(1 for line in f if line.strip())
except OSError:
    crc = 0

received = len([s for s in seen if 1 <= s <= total])
duplicates = sum(n - 1 for n in seen.values())
lost = [s for s in range(1, total + 1) if s not in seen]

print(f"Packets transmitted : {total}")
print(f"Packets received    : {received}")
print(f"PDR                 : {100.0 * received / total:.1f} %")
print(f"Corrupted (CRC)     : {crc}")
print(f"Not received        : {len(lost)}  {lost[:25]}{' ...' if len(lost) > 25 else ''}")
print(f"Duplicates          : {duplicates}")
if rssi:
    print(f"Average RSSI        : {sum(rssi) / len(rssi):.1f} dBm  (min {min(rssi)}, max {max(rssi)})")
    print(f"Average SNR         : {sum(snr) / len(snr):.1f} dB")
