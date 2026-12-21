#!/usr/bin/env python3
"""
lora_gateway.py - receives LoRa packets from the SX1278 (Ra-02) over SPI on a
Raspberry Pi and sends each reading to the KURU-KURU backend (/api/readings).

It replaces both lora_receiver.py and forwarder.py: one script does the whole job.

Expected packet (JSON text sent by the node):
    {"node_id": "NODE-001", "result": "Infected", "battery": 91}
"timestamp" is added here (time the gateway received the packet). "battery" is optional.

Install once on the Pi:
    sudo apt install python3-spidev python3-rpi-lgpio
    pip3 install requests --break-system-packages

Run:
    python3 lora_gateway.py                      # backend on this Pi
    python3 lora_gateway.py --url http://192.168.1.50:5000/api/readings

IMPORTANT: --freq, --sf, --bw, --cr and --sync must match the node's radio settings.
"""
import argparse
import json
import queue
import sys
import threading
import time
from datetime import datetime

try:
    import spidev
except ImportError:
    sys.exit("spidev is not installed. Run: sudo apt install python3-spidev")

try:
    import requests
except ImportError:
    sys.exit("requests is not installed. Run: pip3 install requests --break-system-packages")

try:
    import RPi.GPIO as GPIO   # provided by python3-rpi-lgpio on the Pi 5
    HAS_GPIO = True
except ImportError:
    HAS_GPIO = False

# ---- wiring (same as your SPI test) ----
SPI_BUS = 0
SPI_DEVICE = 0        # CE0 / physical pin 24
SPI_SPEED = 500_000
RST_PIN = 25          # BCM GPIO 25 / physical pin 22

# ---- SX1278 registers ----
REG_FIFO = 0x00
REG_OP_MODE = 0x01
REG_FRF_MSB = 0x06
REG_FRF_MID = 0x07
REG_FRF_LSB = 0x08
REG_LNA = 0x0C
REG_FIFO_ADDR_PTR = 0x0D
REG_FIFO_RX_BASE = 0x0F
REG_FIFO_RX_CURRENT = 0x10
REG_IRQ_FLAGS = 0x12
REG_RX_NB_BYTES = 0x13
REG_PKT_SNR = 0x19
REG_PKT_RSSI = 0x1A
REG_MODEM_CONFIG1 = 0x1D
REG_MODEM_CONFIG2 = 0x1E
REG_PREAMBLE_MSB = 0x20
REG_PREAMBLE_LSB = 0x21
REG_DETECT_OPTIMIZE = 0x31
REG_DETECTION_THRESHOLD = 0x37
REG_SYNC_WORD = 0x39
REG_MODEM_CONFIG3 = 0x26
REG_VERSION = 0x42

IRQ_RX_DONE = 0x40
IRQ_CRC_ERROR = 0x20


def now_iso():
    """Receive time as ISO 8601 with the Pi's UTC offset (+05:30 in Sri Lanka)."""
    return datetime.now().astimezone().isoformat(timespec="seconds")


class SX1278:
    def __init__(self):
        self.spi = spidev.SpiDev()
        self.spi.open(SPI_BUS, SPI_DEVICE)
        self.spi.mode = 0
        self.spi.max_speed_hz = SPI_SPEED
        self.spi.bits_per_word = 8
        self.lf = 0x08  # low-frequency band flag (433 MHz)

    def read(self, reg):
        return self.spi.xfer2([reg & 0x7F, 0x00])[1]

    def write(self, reg, value):
        self.spi.xfer2([reg | 0x80, value & 0xFF])

    @staticmethod
    def reset():
        if not HAS_GPIO:
            print("Warning: GPIO library missing, skipping hardware reset")
            return
        GPIO.setwarnings(False)
        GPIO.setmode(GPIO.BCM)
        GPIO.setup(RST_PIN, GPIO.OUT, initial=GPIO.HIGH)
        GPIO.output(RST_PIN, GPIO.LOW)
        time.sleep(0.01)
        GPIO.output(RST_PIN, GPIO.HIGH)
        time.sleep(0.02)

    def configure(self, freq_mhz, sf, bw_khz, cr, sync):
        self.lf = 0x08 if freq_mhz < 525 else 0x00

        self.write(REG_OP_MODE, 0x00)                 # sleep (FSK) so LoRa can be selected
        time.sleep(0.01)
        self.write(REG_OP_MODE, 0x80 | self.lf)       # LoRa mode, sleep
        time.sleep(0.01)

        frf = int(freq_mhz * 1e6 * (1 << 19) / 32e6)
        self.write(REG_FRF_MSB, (frf >> 16) & 0xFF)
        self.write(REG_FRF_MID, (frf >> 8) & 0xFF)
        self.write(REG_FRF_LSB, frf & 0xFF)

        self.write(REG_LNA, 0x23)                     # max LNA gain, boost on
        self.write(REG_FIFO_RX_BASE, 0x00)
        self.write(REG_FIFO_ADDR_PTR, 0x00)

        bw_code = {125: 7, 250: 8, 500: 9}[bw_khz]
        self.write(REG_MODEM_CONFIG1, (bw_code << 4) | ((cr - 4) << 1))   # explicit header
        self.write(REG_MODEM_CONFIG2, (sf << 4) | 0x04)                   # payload CRC on
        low_data_rate = (2 ** sf) / (bw_khz * 1000.0) > 0.016
        self.write(REG_MODEM_CONFIG3, 0x04 | (0x08 if low_data_rate else 0x00))  # AGC auto

        self.write(REG_PREAMBLE_MSB, 0x00)
        self.write(REG_PREAMBLE_LSB, 0x08)

        if sf == 6:
            self.write(REG_DETECT_OPTIMIZE, 0x05)
            self.write(REG_DETECTION_THRESHOLD, 0x0C)
        else:
            self.write(REG_DETECT_OPTIMIZE, 0x03)
            self.write(REG_DETECTION_THRESHOLD, 0x0A)

        self.write(REG_SYNC_WORD, sync)
        self.write(REG_IRQ_FLAGS, 0xFF)               # clear all flags

    def start_rx(self):
        self.write(REG_OP_MODE, 0x80 | self.lf | 0x05)   # continuous receive

    def poll_packet(self):
        """Returns None, or (payload_bytes, rssi_dbm, snr_db) for one good packet."""
        flags = self.read(REG_IRQ_FLAGS)
        if not flags & IRQ_RX_DONE:
            return None

        self.write(REG_IRQ_FLAGS, 0xFF)               # clear flags
        if flags & IRQ_CRC_ERROR:
            print("Packet dropped: CRC error")
            with open("crc_errors.log", "a") as f:
                f.write(now_iso() + "\n")
            return None

        length = self.read(REG_RX_NB_BYTES)
        self.write(REG_FIFO_ADDR_PTR, self.read(REG_FIFO_RX_CURRENT))
        data = bytes(self.spi.xfer2([REG_FIFO & 0x7F] + [0x00] * length)[1:])

        snr_raw = self.read(REG_PKT_SNR)
        snr = (snr_raw - 256 if snr_raw > 127 else snr_raw) / 4.0
        rssi = self.read(REG_PKT_RSSI) - (164 if self.lf else 157)
        return data, rssi, snr

    def close(self):
        try:
            self.write(REG_OP_MODE, 0x80 | self.lf | 0x01)   # standby
            self.spi.close()
        except Exception:
            pass


def build_reading(raw):
    """Turn the node's JSON into the format /api/readings expects.
    - Packet WITH "result"    -> normal detection result
    - Packet WITHOUT "result" -> paging / alive message (any other fields are optional)"""
    try:
        obj = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None
    if not isinstance(obj, dict) or "node_id" not in obj:
        return None

    if "result" in obj:
        reading = {
            "node_id": obj["node_id"],
            "result": obj["result"],
            "timestamp": now_iso(),
        }
    else:
        reading = {
            "node_id": obj["node_id"],
            "type": "heartbeat",                      # added here, the node does not need to send it
            "last_result": obj.get("last_result"),    # optional
            "error": obj.get("error", 0),             # optional
            "timestamp": now_iso(),
        }

    if obj.get("battery") is not None:                # battery is optional
        reading["battery"] = obj["battery"]
    return reading


def poster(q, url, api_key):
    """Background thread: sends readings so a slow backend never blocks the radio."""
    while True:
        reading = q.get()
        for attempt in range(1, 4):
            try:
                r = requests.post(url, json=reading, headers={"X-API-Key": api_key}, timeout=5)
                print(f"  -> backend {r.status_code}: {r.text.strip()[:100]}")
                if r.status_code < 500:               # 200 saved, 4xx = bad data, no retry
                    break
            except requests.RequestException as exc:
                print(f"  -> backend unreachable (try {attempt}/3): {exc}")
            time.sleep(2)
        else:
            print("  -> gave up on:", reading)


def main():
    ap = argparse.ArgumentParser(description="LoRa SX1278 gateway -> KURU-KURU backend")
    ap.add_argument("--freq", type=float, default=433.0, help="frequency in MHz (default 433.0)")
    ap.add_argument("--sf", type=int, default=7, choices=range(6, 13), help="spreading factor (default 7)")
    ap.add_argument("--bw", type=int, default=125, choices=[125, 250, 500], help="bandwidth kHz (default 125)")
    ap.add_argument("--cr", type=int, default=5, choices=range(5, 9), help="coding rate 4/5..4/8 (default 5)")
    ap.add_argument("--sync", type=lambda v: int(v, 0), default=0x12, help="sync word (default 0x12)")
    ap.add_argument("--url", default="http://127.0.0.1:5000/api/readings")
    ap.add_argument("--api-key", default="dev-key")
    ap.add_argument("--log", default="received_telemetry.jsonl", help="raw packet log (for debugging)")
    args = ap.parse_args()

    SX1278.reset()
    radio = SX1278()
    version = radio.read(REG_VERSION)
    if version != 0x12:
        radio.close()
        sys.exit(f"SX1278 not detected (version register = 0x{version:02X}, expected 0x12). "
                 "Run your SPI test and check wiring.")

    radio.configure(args.freq, args.sf, args.bw, args.cr, args.sync)
    radio.start_rx()
    print(f"Listening: {args.freq} MHz, SF{args.sf}, BW{args.bw} kHz, CR4/{args.cr}, sync 0x{args.sync:02X}")
    print(f"Sending readings to {args.url}")

    q = queue.Queue()
    threading.Thread(target=poster, args=(q, args.url, args.api_key), daemon=True).start()

    try:
        while True:
            packet = radio.poll_packet()
            if packet is None:
                time.sleep(0.01)
                continue

            raw, rssi, snr = packet
            text = raw.decode("utf-8", errors="replace")
            print(f"[{now_iso()}] RSSI {rssi} dBm, SNR {snr:.1f} dB: {text}")

            with open(args.log, "a", encoding="utf-8") as f:
                f.write(json.dumps({"time": now_iso(), "rssi": rssi, "snr": snr, "raw": text}) + "\n")

            reading = build_reading(raw)
            if reading is None:
                print("  -> ignored (not JSON with node_id and result)")
                continue
            q.put(reading)
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        radio.close()


if __name__ == "__main__":
    main()
