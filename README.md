# KURU-KURU · Red Palm Weevil Early Warning System

A full-stack web application for monitoring and early detection of **Red Palm Weevil (RPW)** infestations across coconut plantations. It features a modern, responsive glassmorphic UI built in **pure Vanilla JavaScript/HTML5/CSS3** (zero Node.js, npm, or Vite dependencies) backed by a **Flask REST API**.

---

## Architecture

* **Frontend (`front-end-vanilla/`)**: Pure HTML5, CSS3, modern ES6+ JavaScript. Completely self-contained with offline Lucide SVG icons and local Leaflet vendor files. Zero build steps required.
* **Backend (`back-end/`)**: Python Flask REST API with authentication and tree telemetry management. Directly serves the vanilla frontend at `http://127.0.0.1:5000/`.

---

## The 4 System Status Categories

The entire system classifies each coconut palm and sensor node into one of four standard statuses:

| Status | Tone / Color | Icon | Description |
| :--- | :--- | :--- | :--- |
| **Infected** | Red (`detected`) | `bug` | Urgent physical check required. High acoustic confidence of feeding larvae inside trunk. |
| **Healthy** | Green (`healthy`) | `circle-check` | Normal baseline acoustics. Zero larvae feeding vibrations detected. |
| **Node Not Connected** | Slate Grey (`offline`) | `wifi-off` | Sensor node offline, unreachable, or awaiting wireless signal. |
| **Battery Low** | Amber / Gold (`battery`) | `battery-low` | Node power critically low; requires battery recharge or solar inspection. |

---

## Views & Key Features

### 1. Live Map (Dashboard)
* **Plantation Summary Card**: Live date line, stacked health distribution progress bar, and clickable count filter buttons.
* **Interactive Palm List**: Search by palm or node ID, filter chips (`All`, `Infected`, `Healthy`, `Not Connected`, `Battery Low`), battery % badge, larva confidence %, and acoustic frequency (Hz).
* **Interactive Leaflet Map**:
  * Layer toggle: **Street Map** (OpenStreetMap) vs. **Satellite View** (Esri World Imagery).
  * Custom colored pins matching the 4 statuses with glow rings for infected palms.
  * Real-time GPS geolocation tracking with accuracy radius circle.
  * Custom map controls: Zoom In, Zoom Out, Fit All Palms, Locate Me.
* **Dual Node Registration**:
  * *Map Placement Mode:* Click on the map to drop a draggable pin, select initial status, and register the node.
  * *Manual Coordinates Mode:* Enter exact latitude and longitude coordinates directly.
* **Slide-out Palm Details Panel**:
  * Color-coded header and actionable field advice.
  * Larva confidence %, acoustic frequency (Hz), sensor battery %, coordinates.
  * Instant Google Maps directions link and deletion support for user-registered nodes.

### 2. Overview (Home)
* Hero section with project vision and "How it works" acoustic explanation.
* "Find a palm" instant search box with confidence, frequency, and direct "View on live map" link.
* Live statistics cards and Inspection Priority List for field officers.

### 3. Alerts & Events
* Summary cards for RPW Infected, Not Connected, and Low Battery events.
* Filterable alert feed with severity chips and search bar.
* "Mark as Reviewed" status toggle for field workflow tracking.
* **CSV Export**: One-click download of all detection events for reporting.

### 4. Authentication
* Secure login screen with plantation background.
* Quick-fill demo account buttons for rapid testing.

---

## Demo Login Credentials

| Role | Username | Password |
| :--- | :--- | :--- |
| **Admin** | `admin` | `admin123` |
| **Field Officer** | `officer` | `rpw2026` |

---

## How to Run

1. **Start the Flask Backend:**
   ```bash
   cd back-end
   source venv/bin/activate
   python3 app.py
   ```
2. **Open in Browser:**
   * Go to **http://127.0.0.1:5000/** in your browser. Flask automatically serves the complete vanilla frontend and REST API.

*(Alternatively, you can open `front-end-vanilla/index.html` directly in any web browser without running any web server at all).*

---

## API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Authenticates user with username & password |
| `POST` | `/api/auth/logout` | Clears user session |
| `GET` | `/api/trees` | Returns JSON array of all registered and demo trees |
| `POST` | `/api/trees` | Registers a new tree node (`tree_id`, `node_id`, `latitude`, `longitude`, `status`) |
| `DELETE` | `/api/trees/<tree_id>` | Deletes a user-registered node (original demo trees are protected) |
