import os
import re
import math
import time
import json
import copy
import threading
from datetime import datetime
from flask import Flask, jsonify, request, send_from_directory, redirect
from flask_cors import CORS

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
VANILLA_DIR = os.path.abspath(os.path.join(BASE_DIR, "..", "front-end-vanilla"))

app = Flask(__name__)
CORS(app)

API_KEY = os.environ.get("RPW_API_KEY", "dev-key")
OFFLINE_AFTER = 25 * 60 * 60   # seconds with no report before a node shows "Node Not Connected"

# File where the latest state of every tree is saved, so the last received
# update is still there after a page refresh or a server restart.
DATA_FILE = os.environ.get("RPW_DATA_FILE", os.path.join(BASE_DIR, "trees_data.json"))
_save_lock = threading.Lock()


# ==========================================
# 0. DEMO USER ACCOUNTS
# ==========================================

USERS = {
    "admin": {"password": "admin123", "name": "System Administrator", "role": "Admin"},
    "officer": {"password": "rpw2026", "name": "kurukuru", "role": "Field Officer"},
}


# ==================================================
# 1. AUTHENTICATION
# ==================================================

@app.route("/api/auth/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip().lower()
    password = str(data.get("password", "")).strip()

    if not username or not password:
        return jsonify({"error": "Username and password are required."}), 400

    user = USERS.get(username)
    if not user or user["password"] != password:
        return jsonify({"error": "Invalid username or password."}), 401

    return jsonify({
        "message": "Login successful.",
        "user": {"username": username, "name": user["name"], "role": user["role"]},
        "token": f"token-{username}-session",
    }), 200


@app.route("/api/auth/logout", methods=["POST"])
def logout():
    return jsonify({"message": "Logged out successfully."}), 200


# ==================================================
# 2. DEMO TREES (cannot be deleted)
# ==================================================

DEFAULT_TREES = [

]


def load_trees():
    """Load the saved trees from disk. Falls back to the demo trees on first run."""
    try:
        with open(DATA_FILE, "r", encoding="utf-8") as f:
            saved = json.load(f)
        if isinstance(saved, list):
            return saved
    except (OSError, ValueError):
        pass
    return copy.deepcopy(DEFAULT_TREES)


def save_trees():
    """Write the current trees to disk (atomic, so a crash cannot corrupt the file)."""
    with _save_lock:
        tmp_path = DATA_FILE + ".tmp"
        try:
            with open(tmp_path, "w", encoding="utf-8") as f:
                json.dump(trees, f, indent=2)
            os.replace(tmp_path, DATA_FILE)
        except OSError as e:
            print(f"Could not save trees: {e}")


trees = load_trees()


# ==================================================
# 3. GET ALL TREES
# ==================================================

@app.route("/api/trees", methods=["GET"])
def get_trees():
    now = time.time()
    result = []
    for t in trees:
        item = dict(t)
        last_seen = t.get("last_seen")
        if last_seen and now - last_seen > OFFLINE_AFTER:
            item["status"] = "Node Not Connected"
        result.append(item)
    return jsonify(result)


# ==================================================
# 4. REGISTER A NEW TREE + NODE
# ==================================================

@app.route("/api/trees", methods=["POST"])
def add_tree():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request. Please send JSON data."}), 400

    tree_id = str(data.get("tree_id", "")).strip()
    node_id = str(data.get("node_id", "")).strip()

    if not tree_id or not node_id:
        return jsonify({"error": "Tree ID and Node ID are required."}), 400
    if len(tree_id) > 50 or len(node_id) > 50:
        return jsonify({"error": "Tree ID and Node ID must not exceed 50 characters."}), 400

    if any(t["tree_id"].casefold() == tree_id.casefold() for t in trees):
        return jsonify({"error": "This Tree ID already exists."}), 409
    if any(t["node_id"].casefold() == node_id.casefold() for t in trees):
        return jsonify({"error": "This Node ID is already registered."}), 409

    try:
        latitude = float(data["latitude"])
        longitude = float(data["longitude"])
    except (KeyError, TypeError, ValueError):
        return jsonify({"error": "Valid latitude and longitude are required."}), 400

    if not math.isfinite(latitude) or not math.isfinite(longitude):
        return jsonify({"error": "Coordinates must be finite numbers."}), 400
    if not -90 <= latitude <= 90:
        return jsonify({"error": "Latitude must be between -90 and 90."}), 400
    if not -180 <= longitude <= 180:
        return jsonify({"error": "Longitude must be between -180 and 180."}), 400

    raw_status = str(data.get("status", "Healthy")).strip()
    valid_statuses = ["Healthy", "Infected", "Node Not Connected", "Battery Low"]
    status = raw_status if raw_status in valid_statuses else "Healthy"

    new_tree = {
        "tree_id": tree_id,
        "latitude": latitude,
        "longitude": longitude,
        "status": status,
        "node_id": node_id,
        "battery": 15 if status == "Battery Low" else (0 if status == "Node Not Connected" else 100),
        "last_detection": "Registered today",
        "is_registered": True,
    }
    trees.append(new_tree)
    save_trees()
    return jsonify({"message": "Node registered successfully.", "tree": new_tree}), 201


# ==================================================
# 5. DELETE A REGISTERED NODE
# ==================================================

@app.route("/api/trees/<tree_id>", methods=["DELETE"])
def delete_tree(tree_id):
    tree = next((t for t in trees if t["tree_id"].casefold() == tree_id.casefold()), None)
    if tree is None:
        return jsonify({"error": "Tree or node not found."}), 404
    if tree.get("is_registered") is not True:
        return jsonify({"error": "The original demo trees cannot be deleted."}), 403
    trees.remove(tree)
    save_trees()
    return jsonify({"message": f"Node {tree_id} deleted successfully."}), 200


# ==================================================
# 6. RECEIVE NODE READINGS  (NEW)
# ==================================================

NODE_RE = re.compile(r"^NODE-(\d+)$", re.IGNORECASE)

RESULT_MAP = {
    "healthy": "Healthy",
    "infected": "Infected",
    "skipped_low_battery": "Battery Low",
    "inconclusive": "Inconclusive",
    "sensor_fault": "Sensor Fault",
}


def node_number(node_id):
    """NODE-023 and NODE-23 both become 23, so they match the same tree."""
    m = NODE_RE.match(str(node_id).strip())
    return int(m.group(1)) if m else None


@app.route("/api/readings", methods=["POST"])
def add_reading():
    if request.headers.get("X-API-Key") != API_KEY:
        return jsonify({"error": "Unauthorized."}), 401

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON."}), 400

    number = node_number(data.get("node_id", ""))
    if number is None:
        return jsonify({"error": "node_id must look like NODE-023."}), 400

    tree = next((t for t in trees if node_number(t["node_id"]) == number), None)
    if tree is None:
        return jsonify({"error": "Node is not registered to any tree."}), 404

    is_heartbeat = str(data.get("type", "")).strip().lower() == "heartbeat"

    result = str(data.get("result", "")).strip().lower()
    if not is_heartbeat and result not in RESULT_MAP:
        return jsonify({"error": f"Unknown result '{result}'."}), 400

    try:
        ts = datetime.fromisoformat(str(data.get("timestamp", "")))
    except ValueError:
        return jsonify({"error": "timestamp must be ISO 8601."}), 400

    battery = data.get("battery")
    if battery is not None:
        try:
            battery = float(battery)
        except (TypeError, ValueError):
            return jsonify({"error": "battery must be a number."}), 400
        if not math.isfinite(battery) or not 0 <= battery <= 100:
            return jsonify({"error": "battery must be 0-100."}), 400
        tree["battery"] = battery
    # if battery is missing, the previous value is kept

    if is_heartbeat:
        # Heartbeat = "I am alive". It refreshes the node's last_seen time and battery.
        try:
            error_code = int(data.get("error", 0) or 0)
        except (TypeError, ValueError):
            error_code = 0
        last_result = str(data.get("last_result", "")).strip().lower()

        if error_code != 0:
            tree["status"] = "Sensor Fault"
        elif last_result in RESULT_MAP:
            tree["status"] = RESULT_MAP[last_result]

        tree["last_heartbeat"] = ts.strftime("%Y-%m-%d %H:%M")
        if tree.get("last_detection") in (None, "", "Registered today"):
            tree["last_detection"] = "Heartbeat " + ts.strftime("%Y-%m-%d %H:%M")
    else:
        tree["status"] = RESULT_MAP[result]
        tree["last_detection"] = ts.strftime("%Y-%m-%d %H:%M")

    tree["last_seen"] = time.time()
    save_trees()

    return jsonify({"message": "Reading saved.", "tree": tree}), 200


# ==================================================
# 7. SERVE FRONTEND
# ==================================================

@app.route("/vanilla")
@app.route("/vanilla/")
def vanilla_redirect():
    return redirect("/")


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_frontend(path):
    file_path = os.path.join(VANILLA_DIR, path)
    if path and os.path.isfile(file_path):
        return send_from_directory(VANILLA_DIR, path)
    return send_from_directory(VANILLA_DIR, "index.html")


if __name__ == "__main__":
    app.run(host="0.0.0.0", debug=False)
