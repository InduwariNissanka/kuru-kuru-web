import argparse, json, time
import requests

URL = "http://127.0.0.1:5000/api/readings"
HEADERS = {"X-API-Key": "dev-key"}

def handle(line):
    line = line.strip()
    if not line:
        return
    try:
        payload = json.loads(line)
    except json.JSONDecodeError:
        print("Bad JSON skipped:", line)
        return
    try:
        r = requests.post(URL, json=payload, headers=HEADERS, timeout=5)
        print(r.status_code, r.json())
    except requests.RequestException as e:
        print("Server unreachable:", e)

p = argparse.ArgumentParser()
p.add_argument("--file", help="replay a dummy file (one JSON per line)")
p.add_argument("--port", default="/dev/ttyUSB0")
p.add_argument("--baud", type=int, default=9600)
a = p.parse_args()

if a.file:
    with open(a.file) as f:
        for line in f:
            handle(line)
            time.sleep(3)
else:
    import serial  # pip install pyserial
    with serial.Serial(a.port, a.baud, timeout=1) as ser:
        while True:
            handle(ser.readline().decode("utf-8", errors="ignore"))