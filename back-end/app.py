import os
import re
import math
import time
from datetime import datetime
from flask import Flask, jsonify, request, send_from_directory, redirect
from flask_cors import CORS

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
VANILLA_DIR = os.path.abspath(os.path.join(BASE_DIR, "..", "front-end-vanilla"))

app = Flask(__name__)
CORS(app)

API_KEY = os.environ.get("RPW_API_KEY", "dev-key")
OFFLINE_AFTER = 600  # seconds with no report before a node shows "Node Not Connected"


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

trees = [
    {"tree_id": "T001", "latitude": 6.8215, "longitude": 80.0412, "status": "Healthy",
     "node_id": "NODE-01", "battery": 92, "last_detection": "2026-08-20 09:15", "is_registered": False},
    {"tree_id": "T002", "latitude": 6.8221, "longitude": 80.0420, "status": "Infected",
     "node_id": "NODE-02", "battery": 87, "last_detection": "2026-08-20 10:32", "is_registered": False},
    {"tree_id": "T003", "latitude": 6.8208, "longitude": 80.0405, "status": "Node Not Connected",
     "node_id": "NODE-03", "battery": 0, "last_detection": "Offline (3 days ago)", "is_registered": False},
    {"tree_id": "T004", "latitude": 6.8230, "longitude": 80.0431, "status": "Healthy",
     "node_id": "NODE-04", "battery": 88, "last_detection": "2026-08-20 09:42", "is_registered": False},
    {"tree_id": "T005", "latitude": 6.8218, "longitude": 80.0435, "status": "Battery Low",
     "node_id": "NODE-05", "battery": 14, "last_detection": "2026-08-20 11:10", "is_registered": False},
    {"tree_id": "T006", "latitude": 6.8226, "longitude": 80.0416, "status": "Infected",
     "node_id": "NODE-06", "battery": 64, "last_detection": "2026-08-20 12:45", "is_registered": False},
]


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

    result = str(data.get("result", "")).strip().lower()
    if result not in RESULT_MAP:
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

    tree["status"] = RESULT_MAP[result]
    tree["last_detection"] = ts.strftime("%Y-%m-%d %H:%M")
    tree["last_seen"] = time.time()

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
    app.run(host="0.0.0.0", debug=True)