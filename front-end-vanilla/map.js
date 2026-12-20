/**
 * KURU-KURU · Red Palm Weevil Early Warning System
 * Vanilla JavaScript Application (Zero npm/Vite/React dependencies)
 *
 * Supported Status Categories:
 * 1. Infected (RPW Larvae detected)
 * 2. Healthy (Baseline acoustics normal)
 * 3. Node Not Connected (Offline / Telemetry paused)
 * 4. Battery Low (Power critically depleted)
 * 5. Inconclusive (Session could not be classified)
 * 6. Sensor Fault (Node alive, sensor failed)
 */

(function () {
    "use strict";

    // ==================================================
    // 1. CONFIGURATION & CONSTANTS
    // ==================================================

    const API_BASE =
        window.location.port === "5000" ||
        window.location.pathname.startsWith("/api") ||
        window.location.pathname.startsWith("/vanilla")
            ? "/api"
            : "http://127.0.0.1:5000/api";

    // Language helpers (from i18n.js)
    const t = (key, vars) => window.I18N.t(key, vars);
    const st = (status) => window.I18N.status(status);

    const INITIAL_COORDINATES = [6.817, 79.883];
    const INITIAL_ZOOM = 17;
    const POLL_MS = 5000; // how often the dashboard asks the server for new data

    // The last data received from the server is kept here, so a refresh
    // shows it (instead of the demo values) if the server cannot be reached.
    const TREES_CACHE_KEY = "rpw_last_trees";

    const MOCK_INITIAL_TREES = [      
    ];

    // ==================================================
    // 2. STATE MANAGEMENT
    // ==================================================

    const state = {
        currentUser: null,
        currentTab: "dashboard", // 'dashboard' | 'home' | 'alerts'
        trees: [],
        selectedTree: null,

        // Dashboard filter & search
        statusFilter: "all",
        searchQuery: "",

        // Add node placement mode
        placementMode: false,
        tempMarkerPos: null,
        showManualForm: false,

        // Geolocation
        userLocation: null,
        locationAccuracy: null,
        watchId: null,

        // Map layer
        mapLayer: "street", // 'street' | 'satellite'

        // Alerts state
        alertsFilter: "all",
        alertsSearch: "",
        reviewedAlerts: new Set(),
    };

    // Leaflet map and layer references
    let map = null;
    let streetTileLayer = null;
    let satTileLayer = null;
    let markerLayerGroup = null;
    let tempMarker = null;
    let userMarker = null;
    let accuracyCircle = null;

    // ==================================================
    // 3. ICONS & STYLING HELPERS
    // ==================================================

    // Shows "N/A" when a node did not report its battery level.
    function formatBattery(b) {
        return b === null || b === undefined || Number.isNaN(Number(b))
            ? "N/A"
            : `${Math.round(Number(b))}%`;
    }

    function getStatusTone(status) {
        switch (status) {
            case "Infected":
                return "detected";
            case "Healthy":
                return "healthy";
            case "Node Not Connected":
                return "offline";
            case "Battery Low":
                return "battery";
            case "Inconclusive":
            case "Sensor Fault":
                return "suspected";
            default:
                return "healthy";
        }
    }

    function getStatusIconName(status) {
        switch (status) {
            case "Infected":
                return "bug";
            case "Healthy":
                return "circle-check";
            case "Node Not Connected":
                return "wifi-off";
            case "Battery Low":
                return "battery-low";
            case "Inconclusive":
                return "info";
            case "Sensor Fault":
                return "x";
            default:
                return "circle-check";
        }
    }

    function createLeafletMarkerIcon(status) {
        if (status === "Infected") {
            return L.divIcon({
                className: "custom-marker",
                html: '<div class="marker-pin" style="background-color: #dc2626; width: 24px; height: 24px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 0 6px rgba(220,38,38,0.28), 0 2px 8px rgba(0,0,0,0.4);"></div>',
                iconSize: [26, 26],
                iconAnchor: [13, 13],
            });
        }
        if (status === "Node Not Connected") {
            return L.divIcon({
                className: "custom-marker",
                html: '<div class="marker-pin" style="background-color: #64748b; width: 20px; height: 20px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 2px 6px rgba(0,0,0,0.3);"></div>',
                iconSize: [22, 22],
                iconAnchor: [11, 11],
            });
        }
        if (status === "Battery Low") {
            return L.divIcon({
                className: "custom-marker",
                html: '<div class="marker-pin" style="background-color: #eab308; width: 22px; height: 22px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 0 5px rgba(234,179,8,0.3), 0 2px 6px rgba(0,0,0,0.3);"></div>',
                iconSize: [24, 24],
                iconAnchor: [12, 12],
            });
        }
        if (status === "Inconclusive" || status === "Sensor Fault") {
            return L.divIcon({
                className: "custom-marker",
                html: '<div class="marker-pin" style="background-color: #f97316; width: 22px; height: 22px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 0 5px rgba(249,115,22,0.3), 0 2px 6px rgba(0,0,0,0.3);"></div>',
                iconSize: [24, 24],
                iconAnchor: [12, 12],
            });
        }
        // Healthy (default)
        return L.divIcon({
            className: "custom-marker",
            html: '<div class="marker-pin" style="background-color: #16a34a; width: 20px; height: 20px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 2px 6px rgba(0,0,0,0.4);"></div>',
            iconSize: [22, 22],
            iconAnchor: [11, 11],
        });
    }

    const USER_LOCATION_ICON = L.divIcon({
        className: "user-location-icon",
        html: '<div class="user-location-dot" style="width: 22px; height: 22px; position: relative; border-radius: 50%; background: #2563eb; border: 4px solid white; box-shadow: 0 1px 7px rgba(0,0,0,0.45);"><div class="user-location-pulse" style="position: absolute; inset: -8px; border: 2px solid #3b82f6; border-radius: 50%; opacity: 0.6;"></div></div>',
        iconSize: [26, 26],
        iconAnchor: [13, 13],
    });

    const TEMP_PIN_ICON = L.divIcon({
        className: "temp-placement-marker",
        html: '<div style="background-color: #0d9488; width: 24px; height: 24px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 0 6px rgba(13,148,136,0.35), 0 2px 8px rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: 14px;">+</div>',
        iconSize: [26, 26],
        iconAnchor: [13, 13],
    });

    // ==================================================
    // 4. API CALLS
    // ==================================================

    async function apiLogin(username, password) {
        try {
            const res = await fetch(`${API_BASE}/auth/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username, password }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Login failed");
            }
            return data;
        } catch (err) {
            // Offline fallback demo credentials
            if (
                (username === "admin" && password === "admin123") ||
                (username === "officer" && password === "rpw2026")
            ) {
                return {
                    user: {
                        username,
                        name: username === "admin" ? "System Administrator" : "Janitha Rajapaksha",
                        role: username === "admin" ? "Admin" : "Field Officer",
                    },
                    token: "token-" + username + "-session",
                };
            }
            throw err;
        }
    }

    async function apiLogout() {
        try {
            await fetch(`${API_BASE}/auth/logout`, { method: "POST" });
        } catch (e) {
            // Ignore
        }
    }

    // useFallback = true  -> first load: if the server is unreachable, show the last data
    //                        received from it (saved in this browser), or the demo data
    //                        if nothing has been received yet
    // useFallback = false -> polling: return null so the current data stays on screen
    async function apiFetchTrees(useFallback = true) {
        try {
            const res = await fetch(`${API_BASE}/trees`);
            if (!res.ok) throw new Error("Could not load trees");
            const data = await res.json();

            // Remember the latest data so it survives a refresh
            try {
                localStorage.setItem(TREES_CACHE_KEY, JSON.stringify(data));
            } catch (e) {
                // Storage full or blocked: ignore
            }
            return data;
        } catch (err) {
            console.warn("API unavailable:", err.message);
            if (!useFallback) return null;

            try {
                const cached = localStorage.getItem(TREES_CACHE_KEY);
                if (cached) {
                    const parsed = JSON.parse(cached);
                    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
                }
            } catch (e) {
                // Ignore a broken cache and use the demo data
            }
            return MOCK_INITIAL_TREES;
        }
    }

    async function apiCreateTree(treeData) {
        try {
            const res = await fetch(`${API_BASE}/trees`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(treeData),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to create node");
            return data;
        } catch (err) {
            console.warn("API create tree failed or offline, adding locally:", err.message);
            // Local fallback simulation
            const newTree = {
                tree_id: treeData.tree_id,
                node_id: treeData.node_id,
                status: treeData.status || "Healthy",
                latitude: Number(treeData.latitude),
                longitude: Number(treeData.longitude),
                battery: 98,
                last_detection: "Just now",
                is_registered: true,
            };
            return { message: "Tree registered successfully (local).", tree: newTree };
        }
    }

    async function apiDeleteTree(treeId) {
        try {
            const res = await fetch(`${API_BASE}/trees/${encodeURIComponent(treeId)}`, {
                method: "DELETE",
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to delete node");
            return data;
        } catch (err) {
            console.warn("API delete tree failed or offline, removing locally:", err.message);
            return { message: "Tree deleted locally." };
        }
    }

    // ==================================================
    // 5. APPLICATION INITIALIZATION
    // ==================================================

    document.addEventListener("DOMContentLoaded", () => {
        initAuth();
        initNavigation();
        initLoginForm();
        initHomeFindForm();
        initDashboardControls();
        initMapLayersAndControls();
        initAlertsControls();
        initKeyboardShortcuts();

        // Restore active user if saved
        try {
            const savedUser = localStorage.getItem("rpw_user");
            if (savedUser) {
                state.currentUser = JSON.parse(savedUser);
            }
        } catch (e) {
            state.currentUser = null;
        }

        renderAuthUI();
        if (state.currentUser) {
            loadAndRenderTrees();
        }

        // Redraw everything built by JavaScript when the language changes
        document.addEventListener("kuru:langchange", () => {
            renderAuthUI();
            const lbl = document.getElementById("lbl-toggle-placement");
            if (lbl) lbl.textContent = state.placementMode ? t("dash.cancelPlacement") : t("dash.addMap");
            if (state.selectedTree) renderPalmPanel(state.selectedTree);
            renderHomeView();
            renderDashboardView();
            renderAlertsView();
            updateMapMarkers();
            window.KuruIcons.hydrate(document);
        });

        window.KuruIcons.hydrate(document);
    });

    // ==================================================
    // 6. AUTHENTICATION & LOGIN UI
    // ==================================================

    function initAuth() {
        const logoutBtn = document.getElementById("logout-btn");
        if (logoutBtn) {
            logoutBtn.addEventListener("click", handleLogout);
        }

        const adminDemoBtn = document.getElementById("demo-admin-btn");
        if (adminDemoBtn) {
            adminDemoBtn.addEventListener("click", () => {
                document.getElementById("login-username").value = "admin";
                document.getElementById("login-password").value = "admin123";
            });
        }

        const officerDemoBtn = document.getElementById("demo-officer-btn");
        if (officerDemoBtn) {
            officerDemoBtn.addEventListener("click", () => {
                document.getElementById("login-username").value = "officer";
                document.getElementById("login-password").value = "rpw2026";
            });
        }

        const toggleEyeBtn = document.getElementById("password-toggle");
        if (toggleEyeBtn) {
            toggleEyeBtn.addEventListener("click", () => {
                const passInput = document.getElementById("login-password");
                if (passInput) {
                    passInput.type = passInput.type === "password" ? "text" : "password";
                }
            });
        }
    }

    function initLoginForm() {
        const form = document.getElementById("login-form");
        if (!form) return;

        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const usernameInput = document.getElementById("login-username");
            const passwordInput = document.getElementById("login-password");
            const errAlert = document.getElementById("login-error");
            const submitBtn = document.getElementById("login-submit-btn");

            const username = usernameInput ? usernameInput.value.trim() : "";
            const password = passwordInput ? passwordInput.value.trim() : "";

            if (!username || !password) {
                if (errAlert) {
                    errAlert.textContent = t("login.errEmpty");
                    errAlert.hidden = false;
                }
                return;
            }

            if (errAlert) errAlert.hidden = true;
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = t("login.authenticating");
            }

            try {
                const res = await apiLogin(username, password);
                state.currentUser = res.user;
                localStorage.setItem("rpw_user", JSON.stringify(res.user));
                renderAuthUI();
                await loadAndRenderTrees();
            } catch (err) {
                if (errAlert) {
                    errAlert.textContent = err.message || t("login.errInvalid");
                    errAlert.hidden = false;
                }
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = t("login.submit");
                }
            }
        });
    }

    async function handleLogout() {
        await apiLogout();
        state.currentUser = null;
        localStorage.removeItem("rpw_user");
        renderAuthUI();
    }

    function renderAuthUI() {
        const header = document.getElementById("site-header");
        const loginScreen = document.getElementById("login-screen");
        const userBadge = document.getElementById("user-badge");
        const mobileTabbar = document.getElementById("mobile-tabbar");

        if (state.currentUser) {
            if (loginScreen) loginScreen.hidden = true;
            if (header) header.hidden = false;
            if (mobileTabbar) mobileTabbar.hidden = false;
            if (userBadge) {
                userBadge.textContent = `${state.currentUser.role ? window.I18N.role(state.currentUser.role) : t("topbar.user")}: ${state.currentUser.name || state.currentUser.username}`;
            }
            switchTab(state.currentTab || "dashboard");
        } else {
            if (loginScreen) loginScreen.hidden = false;
            if (header) header.hidden = true;
            if (mobileTabbar) mobileTabbar.hidden = true;
            document.getElementById("view-home").hidden = true;
            document.getElementById("view-dashboard").hidden = true;
            document.getElementById("view-alerts").hidden = true;
            const aboutViewEl = document.getElementById("view-about");
            if (aboutViewEl) aboutViewEl.hidden = true;
            document.body.className = "page-dashboard bg-photo";
        }
    }

    // ==================================================
    // 7. NAVIGATION & TABS
    // ==================================================

    function initNavigation() {
        const navButtons = document.querySelectorAll(".nav-link[data-tab], .tab[data-tab]");
        navButtons.forEach((btn) => {
            btn.addEventListener("click", () => {
                const tab = btn.getAttribute("data-tab");
                switchTab(tab);
            });
        });

        const brandLink = document.getElementById("brand-link");
        if (brandLink) {
            brandLink.addEventListener("click", (e) => {
                e.preventDefault();
                switchTab("home");
            });
        }

        const homeOpenMapBtn = document.getElementById("home-open-map-btn");
        if (homeOpenMapBtn) {
            homeOpenMapBtn.addEventListener("click", () => {
                switchTab("dashboard");
            });
        }
    }

    function switchTab(tabName) {
        if (!state.currentUser) return;
        state.currentTab = tabName;

        // Update nav-link and tab active classes
        const navButtons = document.querySelectorAll(".nav-link[data-tab], .tab[data-tab]");
        navButtons.forEach((btn) => {
            if (btn.getAttribute("data-tab") === tabName) {
                btn.classList.add("active");
            } else {
                btn.classList.remove("active");
            }
        });

        // Hide all views, then show current
        const homeView = document.getElementById("view-home");
        const dashView = document.getElementById("view-dashboard");
        const alertsView = document.getElementById("view-alerts");
        const aboutView = document.getElementById("view-about");

        if (homeView) homeView.hidden = tabName !== "home";
        if (dashView) dashView.hidden = tabName !== "dashboard";
        if (alertsView) alertsView.hidden = tabName !== "alerts";
        if (aboutView) aboutView.hidden = tabName !== "about";

        // Body photo background class
        document.body.className = `page-${tabName} bg-photo`;

        // Render tab contents
        if (tabName === "home") {
            renderHomeView();
        } else if (tabName === "dashboard") {
            renderDashboardView();
            // Refresh leaflet layout
            if (map) {
                setTimeout(() => {
                    map.invalidateSize();
                }, 100);
            }
        } else if (tabName === "alerts") {
            renderAlertsView();
        } else if (tabName === "about") {
            window.scrollTo({ top: 0 });
        }

        window.KuruIcons.hydrate(document);
    }

    // ==================================================
    // 8. DATA LOADING & LIVE REFRESH
    // ==================================================

    async function loadAndRenderTrees() {
        const data = await apiFetchTrees(true);
        state.trees = data;
        renderHomeView();
        renderDashboardView();
        renderAlertsView();
        updateAlertsBadge();
        updateMapMarkers();
    }

    // Called every POLL_MS seconds. Picks up new node readings from the server.
    async function refreshTrees() {
        const data = await apiFetchTrees(false);
        if (!data) return; // server unreachable: keep what is on screen
        state.trees = data;

        // Keep the open details panel in sync with the latest data
        if (state.selectedTree) {
            const fresh = state.trees.find((t) => t.tree_id === state.selectedTree.tree_id);
            if (fresh) {
                state.selectedTree = fresh;
                renderPalmPanel(fresh);
            } else {
                closePalmPanel();
            }
        }

        renderHomeView();
        renderDashboardView();
        renderAlertsView();
        updateAlertsBadge();
        updateMapMarkers();
    }

    setInterval(() => {
        if (state.currentUser && !document.hidden) refreshTrees();
    }, POLL_MS);

    function updateAlertsBadge() {
        const badge = document.getElementById("alerts-badge");
        const mobBadge = document.getElementById("mob-alerts-badge");
        const nonHealthyCount = state.trees.filter((t) => t.status !== "Healthy").length;

        [badge, mobBadge].forEach((b) => {
            if (!b) return;
            if (nonHealthyCount > 0) {
                b.textContent = nonHealthyCount;
                b.hidden = false;
            } else {
                b.hidden = true;
            }
        });
    }

    // ==================================================
    // 9. LEAFLET MAP LOGIC
    // ==================================================

    function initMapLayersAndControls() {
        const mapEl = document.getElementById("map");
        if (!mapEl || map) return;

        // Create Leaflet Map without default zoom control
        map = L.map("map", {
            zoomControl: false,
        }).setView(INITIAL_COORDINATES, INITIAL_ZOOM);

        // Tile layers
        streetTileLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        });

        satTileLayer = L.tileLayer(
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            {
                maxZoom: 19,
                attribution:
                    '&copy; <a href="https://www.esri.com/">Esri</a> &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP',
            }
        );

        streetTileLayer.addTo(map);

        markerLayerGroup = L.layerGroup().addTo(map);

        // Map Click handling (for placement mode)
        map.on("click", (e) => {
            if (state.placementMode) {
                handleMapPlacementClick(e.latlng);
            }
        });

        // Layer switch buttons
        const streetBtn = document.getElementById("layer-street-btn");
        const satBtn = document.getElementById("layer-sat-btn");

        if (streetBtn && satBtn) {
            streetBtn.addEventListener("click", () => {
                if (state.mapLayer !== "street") {
                    state.mapLayer = "street";
                    map.removeLayer(satTileLayer);
                    streetTileLayer.addTo(map);
                    streetBtn.classList.add("active");
                    satBtn.classList.remove("active");
                }
            });

            satBtn.addEventListener("click", () => {
                if (state.mapLayer !== "satellite") {
                    state.mapLayer = "satellite";
                    map.removeLayer(streetTileLayer);
                    satTileLayer.addTo(map);
                    satBtn.classList.add("active");
                    streetBtn.classList.remove("active");
                }
            });
        }

        // Custom Zoom controls
        const zoomInBtn = document.getElementById("map-zoom-in");
        const zoomOutBtn = document.getElementById("map-zoom-out");
        const zoomFitBtn = document.getElementById("map-zoom-fit");
        const locateBtn = document.getElementById("map-locate-btn");
        const dashLocateBtn = document.getElementById("btn-dash-locate");

        if (zoomInBtn) zoomInBtn.addEventListener("click", () => map.zoomIn());
        if (zoomOutBtn) zoomOutBtn.addEventListener("click", () => map.zoomOut());
        if (zoomFitBtn) zoomFitBtn.addEventListener("click", handleFitAllMarkers);
        if (locateBtn) locateBtn.addEventListener("click", handleTrackUserLocation);
        if (dashLocateBtn) dashLocateBtn.addEventListener("click", handleTrackUserLocation);
    }

    function updateMapMarkers() {
        if (!map || !markerLayerGroup) return;
        markerLayerGroup.clearLayers();

        state.trees.forEach((tree) => {
            const icon = createLeafletMarkerIcon(tree.status);
            const marker = L.marker([tree.latitude, tree.longitude], { icon: icon });

            // Popup tooltip
            marker.bindTooltip(`<b>${tree.tree_id}</b> · ${st(tree.status)}`, {
                direction: "top",
                offset: [0, -10],
            });

            marker.on("click", (e) => {
                L.DomEvent.stopPropagation(e);
                selectTree(tree);
            });

            markerLayerGroup.addLayer(marker);
        });

        // Update map legend counts
        const cntInf = document.getElementById("lg-cnt-inf");
        const cntHea = document.getElementById("lg-cnt-hea");
        const cntOff = document.getElementById("lg-cnt-off");
        const cntBat = document.getElementById("lg-cnt-bat");

        if (cntInf) cntInf.textContent = state.trees.filter((t) => t.status === "Infected").length;
        if (cntHea) cntHea.textContent = state.trees.filter((t) => t.status === "Healthy").length;
        if (cntOff) cntOff.textContent = state.trees.filter((t) => t.status === "Node Not Connected").length;
        if (cntBat) cntBat.textContent = state.trees.filter((t) => t.status === "Battery Low").length;
    }

    function handleFitAllMarkers() {
        if (!map || state.trees.length === 0) return;
        const bounds = L.latLngBounds(state.trees.map((t) => [t.latitude, t.longitude]));
        map.fitBounds(bounds, { padding: [50, 50] });
    }

    function selectTree(tree, flyTo = true) {
        state.selectedTree = tree;
        renderPalmPanel(tree);

        if (flyTo && map && tree) {
            map.flyTo([tree.latitude, tree.longitude], 18, {
                animate: true,
                duration: 0.8,
            });
        }
    }

    // ==================================================
    // 10. USER GEOLOCATION TRACKING
    // ==================================================

    function handleTrackUserLocation() {
        if (!navigator.geolocation) {
            showMapNotice(t("notice.geoUnsupported"), 4000);
            return;
        }

        showMapNotice(t("notice.locating"), 3000);

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const lat = pos.coords.latitude;
                const lng = pos.coords.longitude;
                const acc = pos.coords.accuracy;

                state.userLocation = [lat, lng];
                state.locationAccuracy = acc;

                if (!userMarker) {
                    userMarker = L.marker([lat, lng], { icon: USER_LOCATION_ICON }).addTo(map);
                } else {
                    userMarker.setLatLng([lat, lng]);
                }

                if (!accuracyCircle) {
                    accuracyCircle = L.circle([lat, lng], {
                        radius: acc,
                        color: "#3b82f6",
                        fillColor: "#3b82f6",
                        fillOpacity: 0.15,
                        weight: 1.5,
                    }).addTo(map);
                } else {
                    accuracyCircle.setLatLng([lat, lng]);
                    accuracyCircle.setRadius(acc);
                }

                map.flyTo([lat, lng], 18);
                showMapNotice(t("notice.gpsAccuracy", { m: Math.round(acc) }), 4000);
            },
            (err) => {
                showMapNotice(t("notice.gpsError", { msg: err.message }), 4000);
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    }

    function showMapNotice(text, duration = 3500) {
        const bar = document.getElementById("map-notice-bar");
        const msg = document.getElementById("map-notice-text");
        if (!bar || !msg) return;

        msg.textContent = text;
        bar.hidden = false;

        if (bar._timer) clearTimeout(bar._timer);
        bar._timer = setTimeout(() => {
            bar.hidden = true;
        }, duration);
    }

    // ==================================================
    // 11. NODE PLACEMENT & REGISTRATION
    // ==================================================

    function initDashboardControls() {
        // Toggle Map Placement Form
        const btnTogglePlacement = document.getElementById("btn-toggle-placement");
        const formCardMap = document.getElementById("form-card-map");
        const lblPlacement = document.getElementById("lbl-toggle-placement");

        if (btnTogglePlacement) {
            btnTogglePlacement.addEventListener("click", () => {
                state.placementMode = !state.placementMode;
                state.showManualForm = false;
                document.getElementById("form-card-coords").hidden = true;
                syncPalmListVisibility();

                if (state.placementMode) {
                    formCardMap.hidden = false;
                    lblPlacement.textContent = t("dash.cancelPlacement");
                    map.getContainer().style.cursor = "crosshair";
                    showMapNotice(t("notice.dropPin"));
                } else {
                    resetPlacementMode();
                }
            });
        }

        const mapCancelBtn = document.getElementById("map-cancel-btn");
        if (mapCancelBtn) {
            mapCancelBtn.addEventListener("click", resetPlacementMode);
        }

        // Toggle Manual Coordinates Form
        const btnToggleCoords = document.getElementById("btn-toggle-coords");
        const formCardCoords = document.getElementById("form-card-coords");
        const coordCancelBtn = document.getElementById("coord-cancel-btn");
        const palmListSection = document.getElementById("dash-palm-list-section");
        if (btnToggleCoords) {
            btnToggleCoords.addEventListener("click", () => {
                state.showManualForm = !state.showManualForm;
                resetPlacementMode();
                showCoordDetails(false);
                formCardCoords.hidden = !state.showManualForm;
                syncPalmListVisibility();
            });
        }

        if (coordCancelBtn) {
            coordCancelBtn.addEventListener("click", () => {
                formCardCoords.hidden = true;
                state.showManualForm = false;
                resetPlacementMode();
                showCoordDetails(false);
                syncPalmListVisibility();
            });
        }

        const coordSearchBtn = document.getElementById("coord-search-btn");
        if (coordSearchBtn) {
            coordSearchBtn.addEventListener("click", (e) => {
                e.preventDefault();
                handleCoordSearch();
            });
        }

        // If the coordinates are edited after searching, hide the details and remove the pin until Search is clicked again
        ["coord-lat", "coord-lng"].forEach((id) => {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener("input", () => {
                    showCoordDetails(false);
                    if (tempMarker) {
                        map.removeLayer(tempMarker);
                        tempMarker = null;
                    }
                    state.tempMarkerPos = null;
                });
            }
        });

        // Form Submit: Map Placement
        const formMap = document.getElementById("form-map-placement");
        if (formMap) {
            formMap.addEventListener("submit", handleSaveMapPlacement);
        }

        // Form Submit: Manual Coords
        const formCoords = document.getElementById("form-manual-coords");
        if (formCoords) {
            formCoords.addEventListener("submit", handleSaveManualCoords);
        }

        // Live map search input
        const searchInput = document.getElementById("dash-search-input");
        if (searchInput) {
            searchInput.addEventListener("input", (e) => {
                state.searchQuery = e.target.value;
                renderDashboardPalmList();
            });
        }

        // Filter chips on dashboard
        const chips = document.querySelectorAll("#dash-filter-chips .chip");
        chips.forEach((chip) => {
            chip.addEventListener("click", () => {
                chips.forEach((c) => c.classList.remove("active"));
                chip.classList.add("active");
                state.statusFilter = chip.getAttribute("data-filter");
                renderDashboardPalmList();
            });
        });

        // Count buttons filter on dashboard
        const countBtns = document.querySelectorAll(".side .counts .count");
        countBtns.forEach((btn) => {
            btn.addEventListener("click", () => {
                const filter = btn.getAttribute("data-filter");
                state.statusFilter = filter;

                // Sync with chip active state
                chips.forEach((c) => {
                    if (c.getAttribute("data-filter") === filter) c.classList.add("active");
                    else c.classList.remove("active");
                });

                renderDashboardPalmList();
            });
        });

        // Close details panel button
        const closePanelBtn = document.getElementById("pnl-close-btn");
        if (closePanelBtn) {
            closePanelBtn.addEventListener("click", () => {
                closePalmPanel();
            });
        }

        // Delete tree button
        const deleteTreeBtn = document.getElementById("pnl-delete-btn");
        if (deleteTreeBtn) {
            deleteTreeBtn.addEventListener("click", handleDeleteSelectedTree);
        }
    }

    // Hides the Palms List while the "Register via Coordinates" form is open.
function syncPalmListVisibility() {
  const section = document.getElementById("dash-palm-list-section");
  if (!section) return;
  section.hidden = state.showManualForm || state.placementMode;
}

    function resetPlacementMode() {
        state.placementMode = false;
        const formCardMap = document.getElementById("form-card-map");
        const lblPlacement = document.getElementById("lbl-toggle-placement");
        if (formCardMap) formCardMap.hidden = true;
        if (lblPlacement) lblPlacement.textContent = t("dash.addMap");
        if (map) map.getContainer().style.cursor = "";

        if (tempMarker) {
            map.removeLayer(tempMarker);
            tempMarker = null;
        }
        state.tempMarkerPos = null;
         syncPalmListVisibility();
    }

    function showCoordDetails(show) {
        const box = document.getElementById("coord-node-details");
        if (!box) return;
        box.hidden = !show;
        box.style.display = show ? "grid" : "none";
    }

    function handleCoordSearch() {
        const latInput = document.getElementById("coord-lat");
        const lngInput = document.getElementById("coord-lng");
        const errEl = document.getElementById("coords-form-error");
        const lat = latInput ? parseFloat(latInput.value) : NaN;
        const lng = lngInput ? parseFloat(lngInput.value) : NaN;

        if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
            if (errEl) {
                errEl.textContent = t("form.errCoords");
                errEl.hidden = false;
            }
            showCoordDetails(false);
            return;
        }
        if (errEl) errEl.hidden = true;

        state.tempMarkerPos = [lat, lng];
        if (!tempMarker) {
            tempMarker = L.marker([lat, lng], { icon: TEMP_PIN_ICON, draggable: true }).addTo(map);
            tempMarker.on("dragend", (e) => {
                const pos = e.target.getLatLng();
                state.tempMarkerPos = [pos.lat, pos.lng];
                if (latInput) latInput.value = pos.lat.toFixed(6);
                if (lngInput) lngInput.value = pos.lng.toFixed(6);
            });
        } else {
            tempMarker.setLatLng([lat, lng]);
        }

        map.flyTo([lat, lng], 18, { animate: true, duration: 0.8 });
        showCoordDetails(true);
        showMapNotice(t("notice.locationFound"));
    }

    function handleMapPlacementClick(latlng) {
        state.tempMarkerPos = [latlng.lat, latlng.lng];

        if (!tempMarker) {
            tempMarker = L.marker(latlng, {
                icon: TEMP_PIN_ICON,
                draggable: true,
            }).addTo(map);

            tempMarker.on("dragend", (e) => {
                const pos = e.target.getLatLng();
                state.tempMarkerPos = [pos.lat, pos.lng];
                updatePlacementInputs(pos.lat, pos.lng);
            });
        } else {
            tempMarker.setLatLng(latlng);
        }

        updatePlacementInputs(latlng.lat, latlng.lng);
        showMapNotice(t("notice.pinPlaced"));
    }

    function updatePlacementInputs(lat, lng) {
        const latInput = document.getElementById("map-lat");
        const lngInput = document.getElementById("map-lng");
        if (latInput) latInput.value = lat.toFixed(6);
        if (lngInput) lngInput.value = lng.toFixed(6);
    }

    async function handleSaveMapPlacement(e) {
        e.preventDefault();
        const treeIdInput = document.getElementById("map-tree-id");
        const nodeIdInput = document.getElementById("map-node-id");
        const statusInput = document.getElementById("map-status");
        const errEl = document.getElementById("map-form-error");
        const saveBtn = document.getElementById("map-save-btn");

        if (!state.tempMarkerPos) {
            if (errEl) {
                errEl.textContent = t("form.errPinFirst");
                errEl.hidden = false;
            }
            return;
        }

        const treeId = treeIdInput ? treeIdInput.value.trim() : "";
        const nodeId = nodeIdInput ? nodeIdInput.value.trim() : "";
        const status = statusInput ? statusInput.value : "Healthy";

        if (!treeId || !nodeId) {
            if (errEl) {
                errEl.textContent = t("form.errIds");
                errEl.hidden = false;
            }
            return;
        }

        if (errEl) errEl.hidden = true;
        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.textContent = t("form.saving");
        }

        try {
            await apiCreateTree({
                tree_id: treeId,
                node_id: nodeId,
                status: status,
                latitude: state.tempMarkerPos[0],
                longitude: state.tempMarkerPos[1],
            });

            // Reload trees and select the newly added tree
            await loadAndRenderTrees();
            resetPlacementMode();
            if (treeIdInput) treeIdInput.value = "";
            if (nodeIdInput) nodeIdInput.value = "";

            const addedTree = state.trees.find((t) => t.tree_id.toLowerCase() === treeId.toLowerCase());
            if (addedTree) selectTree(addedTree);
            showMapNotice(t("notice.registered", { id: treeId }));
        } catch (err) {
            if (errEl) {
                errEl.textContent = err.message || t("form.errRegister");
                errEl.hidden = false;
            }
        } finally {
            if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.textContent = t("form.save");
            }
        }
    }

    async function handleSaveManualCoords(e) {
        e.preventDefault();
        const detailsBox = document.getElementById("coord-node-details");
        if (detailsBox && detailsBox.hidden) {
            handleCoordSearch();
            return;
        }
        const treeIdInput = document.getElementById("coord-tree-id");
        const nodeIdInput = document.getElementById("coord-node-id");
        const latInput = document.getElementById("coord-lat");
        const lngInput = document.getElementById("coord-lng");
        const statusInput = document.getElementById("coord-status");
        const errEl = document.getElementById("coords-form-error");
        const saveBtn = document.getElementById("coord-save-btn");

        const treeId = treeIdInput ? treeIdInput.value.trim() : "";
        const nodeId = nodeIdInput ? nodeIdInput.value.trim() : "";
        const lat = latInput ? parseFloat(latInput.value) : NaN;
        const lng = lngInput ? parseFloat(lngInput.value) : NaN;
        const status = statusInput ? statusInput.value : "Healthy";

        if (!treeId || !nodeId) {
            if (errEl) {
                errEl.textContent = t("form.errIds");
                errEl.hidden = false;
            }
            return;
        }

        if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
            if (errEl) {
                errEl.textContent = t("form.errCoords");
                errEl.hidden = false;
            }
            return;
        }

        if (errEl) errEl.hidden = true;
        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.textContent = t("form.adding");
        }

        try {
            await apiCreateTree({
                tree_id: treeId,
                node_id: nodeId,
                status: status,
                latitude: lat,
                longitude: lng,
            });

            await loadAndRenderTrees();
            document.getElementById("form-card-coords").hidden = true;
            state.showManualForm = false;
            syncPalmListVisibility();
            showCoordDetails(false);
            resetPlacementMode();
            if (treeIdInput) treeIdInput.value = "";
            if (nodeIdInput) nodeIdInput.value = "";
            if (latInput) latInput.value = "";
            if (lngInput) lngInput.value = "";

            const addedTree = state.trees.find((t) => t.tree_id.toLowerCase() === treeId.toLowerCase());
            if (addedTree) selectTree(addedTree);
            showMapNotice(t("notice.registered", { id: treeId }));
        } catch (err) {
            if (errEl) {
                errEl.textContent = err.message || t("form.errRegister");
                errEl.hidden = false;
            }
        } finally {
            if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.textContent = t("form.save");
            }
        }
    }

    async function handleDeleteSelectedTree() {
        if (!state.selectedTree) return;
        const tree = state.selectedTree;

        const confirmed = window.confirm(
            t("delete.confirm", { tree: tree.tree_id, node: tree.node_id })
        );
        if (!confirmed) return;

        const deleteBtn = document.getElementById("pnl-delete-btn");
        if (deleteBtn) {
            deleteBtn.disabled = true;
            deleteBtn.textContent = t("delete.deleting");
        }

        try {
            await apiDeleteTree(tree.tree_id);
            closePalmPanel();
            await loadAndRenderTrees();
            showMapNotice(t("notice.deleted", { id: tree.tree_id }));
        } catch (err) {
            window.alert(err.message || t("delete.failed"));
        } finally {
            if (deleteBtn) {
                deleteBtn.disabled = false;
                deleteBtn.innerHTML = `<span data-icon="x" data-size="15"></span><span>${t("panel.delete")}</span>`;
                window.KuruIcons.hydrate(deleteBtn);
            }
        }
    }

    // ==================================================
    // 12. DETAILS SLIDE-OUT PANEL
    // ==================================================

    function renderPalmPanel(tree) {
        const panel = document.getElementById("palm-panel");
        if (!panel || !tree) return;

        const tone = getStatusTone(tree.status);
        const iconName = getStatusIconName(tree.status);

        // Header
        const headEl = document.getElementById("panel-head-el");
        if (headEl) headEl.className = `panel-head h-${tone}`;

        const treeIdEl = document.getElementById("pnl-tree-id");
        if (treeIdEl) treeIdEl.textContent = tree.tree_id;

        const nodeIdEl = document.getElementById("pnl-node-id");
        if (nodeIdEl) nodeIdEl.textContent = t("panel.sensorNode", { node: tree.node_id });

        const pillEl = document.getElementById("pnl-pill");
        if (pillEl) {
            pillEl.className = `pill pill-${tone}`;
            pillEl.innerHTML = `<span data-icon="${iconName}" data-size="14"></span><span>${st(tree.status)}</span>`;
        }

        const timeEl = document.getElementById("pnl-time");
        if (timeEl) timeEl.textContent = tree.last_detection || t("panel.today");

        // Callout advice
        const callout = document.getElementById("pnl-callout");
        const calloutIc = document.getElementById("pnl-callout-ic");
        const calloutTitle = document.getElementById("pnl-callout-title");
        const calloutText = document.getElementById("pnl-callout-text");

        if (tree.status === "Infected") {
            if (callout) callout.className = "callout callout-danger";
            if (calloutIc) calloutIc.innerHTML = `<span data-icon="bug" data-size="18"></span>`;
            if (calloutTitle) calloutTitle.textContent = t("callout.infTitle");
            if (calloutText)
                calloutText.textContent =
                    t("callout.infText");
        } else if (tree.status === "Node Not Connected") {
            if (callout) callout.className = "callout callout-warn";
            if (calloutIc) calloutIc.innerHTML = `<span data-icon="wifi-off" data-size="18"></span>`;
            if (calloutTitle) calloutTitle.textContent = t("callout.offTitle");
            if (calloutText)
                calloutText.textContent =
                    t("callout.offText");
        } else if (tree.status === "Battery Low") {
            if (callout) callout.className = "callout callout-warn";
            if (calloutIc) calloutIc.innerHTML = `<span data-icon="battery-low" data-size="18"></span>`;
            if (calloutTitle) calloutTitle.textContent = t("callout.batTitle");
            if (calloutText)
                calloutText.textContent =
                    t("callout.batText");
        } else if (tree.status === "Inconclusive" || tree.status === "Sensor Fault") {
            if (callout) callout.className = "callout callout-suspected";
            if (calloutIc) calloutIc.innerHTML = `<span data-icon="${iconName}" data-size="18"></span>`;
            if (calloutTitle)
                calloutTitle.textContent =
                    tree.status === "Sensor Fault" ? t("callout.faultTitle") : t("callout.inconTitle");
            if (calloutText)
                calloutText.textContent =
                    tree.status === "Sensor Fault"
                        ? t("callout.faultText")
                        : t("callout.inconText");
        } else {
            if (callout) callout.className = "callout callout-ok";
            if (calloutIc) calloutIc.innerHTML = `<span data-icon="circle-check" data-size="18"></span>`;
            if (calloutTitle) calloutTitle.textContent = t("callout.okTitle");
            if (calloutText)
                calloutText.textContent = t("callout.okText");
        }

        // Metrics
        const batEl = document.getElementById("pnl-bat");
        if (batEl) batEl.textContent = formatBattery(tree.battery);

        const typeEl = document.getElementById("pnl-type");
        if (typeEl) typeEl.textContent = tree.is_registered ? t("panel.registered") : t("panel.baseline");

        const latEl = document.getElementById("pnl-lat");
        if (latEl) latEl.textContent = tree.latitude.toFixed(6);

        const lngEl = document.getElementById("pnl-lng");
        if (lngEl) lngEl.textContent = tree.longitude.toFixed(6);

        // Directions link
        const dirBtn = document.getElementById("pnl-directions-btn");
        if (dirBtn) {
            dirBtn.href = `https://www.google.com/maps/dir/?api=1&destination=${tree.latitude},${tree.longitude}`;
        }

        // Delete button (only show for registered trees)
        const delBtn = document.getElementById("pnl-delete-btn");
        if (delBtn) {
            delBtn.hidden = !tree.is_registered;
        }

        panel.classList.add("open");
        window.KuruIcons.hydrate(panel);
    }

    function closePalmPanel() {
        const panel = document.getElementById("palm-panel");
        if (panel) panel.classList.remove("open");
        state.selectedTree = null;
    }

    function initKeyboardShortcuts() {
        window.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                closePalmPanel();
                if (state.placementMode) resetPlacementMode();
            }
        });
    }

    // ==================================================
    // 13. DASHBOARD VIEW RENDERING
    // ==================================================

    function renderDashboardView() {
        const total = state.trees.length;
        const infCount = state.trees.filter((t) => t.status === "Infected").length;
        const heaCount = state.trees.filter((t) => t.status === "Healthy").length;
        const offCount = state.trees.filter((t) => t.status === "Node Not Connected").length;
        const batCount = state.trees.filter((t) => t.status === "Battery Low").length;

        // Count values
        const valInf = document.getElementById("cnt-val-detected");
        const valHea = document.getElementById("cnt-val-healthy");
        const valOff = document.getElementById("cnt-val-offline");
        const valBat = document.getElementById("cnt-val-battery");

        if (valInf) valInf.textContent = infCount;
        if (valHea) valHea.textContent = heaCount;
        if (valOff) valOff.textContent = offCount;
        if (valBat) valBat.textContent = batCount;

        // Chips numbers
        const chipAll = document.getElementById("chip-val-all");
        const chipInf = document.getElementById("chip-val-inf");
        const chipHea = document.getElementById("chip-val-hea");
        const chipOff = document.getElementById("chip-val-off");
        const chipBat = document.getElementById("chip-val-bat");

        if (chipAll) chipAll.textContent = total;
        if (chipInf) chipInf.textContent = infCount;
        if (chipHea) chipHea.textContent = heaCount;
        if (chipOff) chipOff.textContent = offCount;
        if (chipBat) chipBat.textContent = batCount;

        // Stacked Bar
        const stackEl = document.getElementById("dash-stack");
        if (stackEl) {
            const pInf = total ? ((infCount / total) * 100).toFixed(1) : 0;
            const pHea = total ? ((heaCount / total) * 100).toFixed(1) : 0;
            const pOff = total ? ((offCount / total) * 100).toFixed(1) : 0;
            const pBat = total ? ((batCount / total) * 100).toFixed(1) : 0;

            stackEl.innerHTML = `
                <div class="seg seg-detected" style="width: ${pInf}%;" title="${st("Infected")}: ${infCount}"></div>
                <div class="seg seg-healthy" style="width: ${pHea}%;" title="${st("Healthy")}: ${heaCount}"></div>
                <div class="seg seg-offline" style="width: ${pOff}%;" title="${t("status.notConnected")}: ${offCount}"></div>
                <div class="seg seg-battery" style="width: ${pBat}%;" title="${st("Battery Low")}: ${batCount}"></div>
            `;
        }

        renderDashboardPalmList();
    }

    function renderDashboardPalmList() {
        const listEl = document.getElementById("dash-palm-list");
        const countEl = document.getElementById("dash-list-count");
        if (!listEl) return;

        const q = state.searchQuery.trim().toLowerCase();
        const f = state.statusFilter;

        const filtered = state.trees.filter((tree) => {
            if (f === "detected" && tree.status !== "Infected") return false;
            if (f === "healthy" && tree.status !== "Healthy") return false;
            if (f === "offline" && tree.status !== "Node Not Connected") return false;
            if (f === "battery" && tree.status !== "Battery Low") return false;

            if (q) {
                return (
                    tree.tree_id.toLowerCase().includes(q) ||
                    tree.node_id.toLowerCase().includes(q)
                );
            }
            return true;
        });

        if (countEl) countEl.textContent = filtered.length;

        if (filtered.length === 0) {
            listEl.innerHTML = `
                <div class="empty">
                    <span class="ic-big"><span data-icon="search" data-size="28"></span></span>
                    <b>${t("list.emptyTitle")}</b>
                    <p class="muted">${t("list.emptyText")}</p>
                </div>
            `;
            window.KuruIcons.hydrate(listEl);
            return;
        }

        listEl.innerHTML = filtered
            .map((tree) => {
                const tone = getStatusTone(tree.status);
                const iconName = getStatusIconName(tree.status);
                const isSelected = state.selectedTree && state.selectedTree.tree_id === tree.tree_id;

                return `
                    <div class="att-row ${isSelected ? "selected" : ""}" data-tree-id="${tree.tree_id}">
                        <span class="ic-circle ic-${tone}">
                            <span data-icon="${iconName}" data-size="16"></span>
                        </span>
                        <div class="att-main">
                            <span class="att-id">${tree.tree_id} · <small style="color:var(--ink-3); font-weight:normal;">${tree.node_id}</small></span>
                            <span class="att-sub">${t("list.rowSub", { bat: formatBattery(tree.battery), time: tree.last_detection || t("list.noData") })}</span>
                        </div>
                        <span class="pill pill-${tone} pill-sm">${st(tree.status)}</span>
                    </div>
                `;
            })
            .join("");

        // Attach click listeners to rows
        listEl.querySelectorAll(".att-row").forEach((row) => {
            row.addEventListener("click", () => {
                const tid = row.getAttribute("data-tree-id");
                const target = state.trees.find((t) => t.tree_id === tid);
                if (target) selectTree(target);
            });
        });

        window.KuruIcons.hydrate(listEl);
    }

    // ==================================================
    // 14. HOME VIEW RENDERING & FIND PALM
    // ==================================================

    function initHomeFindForm() {
        const form = document.getElementById("home-find-form");
        if (!form) return;

        form.addEventListener("submit", (e) => {
            e.preventDefault();
            const input = document.getElementById("home-find-input");
            const errEl = document.getElementById("home-find-error");
            const resEl = document.getElementById("home-find-result");

            const q = input ? input.value.trim().toLowerCase() : "";
            if (!q) {
                if (errEl) {
                    errEl.textContent = t("find.errEmpty");
                    errEl.hidden = false;
                }
                if (resEl) resEl.hidden = true;
                return;
            }

            const match = state.trees.find(
                (t) =>
                    t.tree_id.toLowerCase() === q ||
                    t.tree_id.toLowerCase().includes(q) ||
                    t.node_id.toLowerCase().includes(q)
            );

            if (match) {
                if (errEl) errEl.hidden = true;
                renderHomeFindResult(match);
            } else {
                if (errEl) {
                    errEl.textContent = t("find.errNone", { q: input.value.trim() });
                    errEl.hidden = false;
                }
                if (resEl) resEl.hidden = true;
            }
        });
    }

    function renderHomeFindResult(tree) {
        const resEl = document.getElementById("home-find-result");
        if (!resEl) return;

        const tone = getStatusTone(tree.status);
        resEl.style.background = `var(--${tone}-tint)`;
        resEl.style.border = `1px solid var(--line-2)`;

        resEl.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center;">
                <strong style="font-size: 16px;">${tree.tree_id} (${tree.node_id})</strong>
                <span class="pill pill-${tone}">${st(tree.status)}</span>
            </div>
            <p style="margin: 8px 0 12px; font-size: 13.5px; color: var(--ink-2);">
                ${t("find.resultLine", { bat: formatBattery(tree.battery), time: tree.last_detection || "N/A" })}
            </p>
            <button type="button" class="btn btn-secondary btn-sm btn-block" id="find-view-map-btn">
                <span data-icon="map" data-size="15"></span>
                <span>${t("find.viewOnMap")}</span>
            </button>
        `;

        resEl.hidden = false;
        window.KuruIcons.hydrate(resEl);

        const btn = document.getElementById("find-view-map-btn");
        if (btn) {
            btn.addEventListener("click", () => {
                switchTab("dashboard");
                selectTree(tree);
            });
        }
    }

    function renderHomeView() {
        const total = state.trees.length;
        const infCount = state.trees.filter((t) => t.status === "Infected").length;
        const heaCount = state.trees.filter((t) => t.status === "Healthy").length;
        const offCount = state.trees.filter((t) => t.status === "Node Not Connected").length;
        const batCount = state.trees.filter((t) => t.status === "Battery Low").length;
        const attList = state.trees.filter((t) => t.status !== "Healthy");

        const statTot = document.getElementById("stat-total");
        const statInf = document.getElementById("stat-infected");
        const statHea = document.getElementById("stat-healthy");
        const statOff = document.getElementById("stat-offline");
        const statBat = document.getElementById("stat-battery");

        if (statTot) statTot.textContent = total;
        if (statInf) statInf.textContent = infCount;
        if (statHea) statHea.textContent = heaCount;
        if (statOff) statOff.textContent = offCount;
        if (statBat) statBat.textContent = batCount;

        const attCountEl = document.getElementById("home-att-count");
        if (attCountEl) attCountEl.textContent = attList.length;

        const attListEl = document.getElementById("home-att-list");
        if (!attListEl) return;

        if (attList.length === 0) {
            attListEl.innerHTML = `
                <div class="empty" style="grid-column: 1 / -1;">
                    <span class="ic-big"><span data-icon="circle-check" data-size="32"></span></span>
                    <b>${t("prio.emptyTitle")}</b>
                    <p class="muted">${t("prio.emptyText")}</p>
                </div>
            `;
            window.KuruIcons.hydrate(attListEl);
            return;
        }

        attListEl.innerHTML = attList
            .map((palm) => {
                const tone = getStatusTone(palm.status);
                const iconName = getStatusIconName(palm.status);

                return `
                    <div class="row home-palm-card" data-tree-id="${palm.tree_id}" style="background: #fff; border: 1px solid var(--line); padding: 12px; border-radius: 12px; cursor: pointer; transition: all 0.15s ease;">
                        <span class="ic-circle ic-${tone}">
                            <span data-icon="${iconName}" data-size="17"></span>
                        </span>
                        <div class="row-main">
                            <span class="row-id">${palm.tree_id} · <small style="color:var(--ink-3); font-weight:normal;">${palm.node_id}</small></span>
                            <span class="row-sub">${t("list.rowSub", { bat: formatBattery(palm.battery), time: palm.last_detection || t("list.noData") })}</span>
                        </div>
                        <span class="pill pill-${tone} pill-sm">${st(palm.status)}</span>
                    </div>
                `;
            })
            .join("");

        attListEl.querySelectorAll(".home-palm-card").forEach((card) => {
            card.addEventListener("click", () => {
                const tid = card.getAttribute("data-tree-id");
                const palm = state.trees.find((t) => t.tree_id === tid);
                if (palm) {
                    switchTab("dashboard");
                    selectTree(palm);
                }
            });
        });

        window.KuruIcons.hydrate(attListEl);
    }

    // ==================================================
    // 15. ALERTS VIEW RENDERING & CSV EXPORT
    // ==================================================

    function initAlertsControls() {
        const chips = document.querySelectorAll("#alerts-filter-chips .chip");
        chips.forEach((chip) => {
            chip.addEventListener("click", () => {
                chips.forEach((c) => c.classList.remove("active"));
                chip.classList.add("active");
                state.alertsFilter = chip.getAttribute("data-alt-filter");
                renderAlertsView();
            });
        });

        const searchInput = document.getElementById("alerts-search-input");
        if (searchInput) {
            searchInput.addEventListener("input", (e) => {
                state.alertsSearch = e.target.value;
                renderAlertsView();
            });
        }

        const csvBtn = document.getElementById("alerts-csv-btn");
        if (csvBtn) {
            csvBtn.addEventListener("click", exportAlertsCSV);
        }
    }

    function generateAlertsData() {
        const alerts = [];
        state.trees.forEach((tree) => {
            if (tree.status === "Infected") {
                alerts.push({
                    id: `alt-${tree.tree_id}-inf`,
                    treeId: tree.tree_id,
                    nodeId: tree.node_id,
                    type: "rpw_detected",
                    tone: "detected",
                    icon: "bug",
                    title: t("alert.infTitle", { id: tree.tree_id }),
                    value: t("alert.infValue"),
                    sub: t("alert.infSub", { bat: formatBattery(tree.battery) }),
                    time: tree.last_detection || "Today 10:32",
                    tree: tree,
                });
            }
            if (tree.status === "Node Not Connected") {
                alerts.push({
                    id: `alt-${tree.tree_id}-offline`,
                    treeId: tree.tree_id,
                    nodeId: tree.node_id,
                    type: "sensor_offline",
                    tone: "offline",
                    icon: "wifi-off",
                    title: t("alert.offTitle", { id: tree.tree_id }),
                    value: t("alert.offValue"),
                    sub: t("alert.offSub", { node: tree.node_id }),
                    time: tree.last_detection || t("alert.offTime"),
                    tree: tree,
                });
            }
            if (tree.status === "Battery Low" || (tree.battery != null && tree.battery < 20)) {
                alerts.push({
                    id: `alt-${tree.tree_id}-bat`,
                    treeId: tree.tree_id,
                    nodeId: tree.node_id,
                    type: "low_battery",
                    tone: "battery",
                    icon: "battery-low",
                    title: t("alert.batTitle", { node: tree.node_id }),
                    value: t("alert.batValue", { bat: formatBattery(tree.battery) }),
                    sub: t("alert.batSub", { id: tree.tree_id }),
                    time: tree.last_detection || "Today 11:10",
                    tree: tree,
                });
            }
            if (tree.status === "Inconclusive" || tree.status === "Sensor Fault") {
                alerts.push({
                    id: `alt-${tree.tree_id}-fault`,
                    treeId: tree.tree_id,
                    nodeId: tree.node_id,
                    type: "sensor_issue",
                    tone: "suspected",
                    icon: getStatusIconName(tree.status),
                    title: t("alert.faultTitle", { status: st(tree.status), id: tree.tree_id }),
                    value: st(tree.status),
                    sub: t("alert.faultSub", { node: tree.node_id }),
                    time: tree.last_detection || "Today",
                    tree: tree,
                });
            }
        });
        return alerts;
    }

    function renderAlertsView() {
        const allAlerts = generateAlertsData();

        const infAlerts = allAlerts.filter((a) => a.tone === "detected");
        const offAlerts = allAlerts.filter((a) => a.tone === "offline");
        const batAlerts = allAlerts.filter((a) => a.tone === "battery");

        // Top summary tiles
        const cntInf = document.getElementById("alt-cnt-inf");
        const cntOff = document.getElementById("alt-cnt-off");
        const cntBat = document.getElementById("alt-cnt-bat");

        if (cntInf) cntInf.textContent = infAlerts.length;
        if (cntOff) cntOff.textContent = offAlerts.length;
        if (cntBat) cntBat.textContent = batAlerts.length;

        // Filter chips counts
        const chipAll = document.getElementById("alt-chip-all");
        const chipInf = document.getElementById("alt-chip-inf");
        const chipOff = document.getElementById("alt-chip-off");
        const chipBat = document.getElementById("alt-chip-bat");

        if (chipAll) chipAll.textContent = allAlerts.length;
        if (chipInf) chipInf.textContent = infAlerts.length;
        if (chipOff) chipOff.textContent = offAlerts.length;
        if (chipBat) chipBat.textContent = batAlerts.length;

        // Filtering
        const f = state.alertsFilter;
        const q = state.alertsSearch.trim().toLowerCase();

        const filtered = allAlerts.filter((alt) => {
            if (f === "detected" && alt.tone !== "detected") return false;
            if (f === "offline" && alt.tone !== "offline") return false;
            if (f === "battery" && alt.tone !== "battery") return false;

            if (q) {
                return (
                    alt.treeId.toLowerCase().includes(q) ||
                    alt.nodeId.toLowerCase().includes(q) ||
                    alt.title.toLowerCase().includes(q)
                );
            }
            return true;
        });

        const container = document.getElementById("alerts-list-container");
        if (!container) return;

        if (filtered.length === 0) {
            container.innerHTML = `
                <div class="empty">
                    <span class="ic-big"><span data-icon="circle-check" data-size="32"></span></span>
                    <b>${t("alerts.emptyTitle")}</b>
                    <p class="muted">${t("alerts.emptyText")}</p>
                </div>
            `;
            window.KuruIcons.hydrate(container);
            return;
        }

        container.innerHTML = filtered
            .map((alt) => {
                const isReviewed = state.reviewedAlerts.has(alt.id);
                const iconName = alt.icon || "bug";

                return `
                    <div class="alert-item" style="display: flex; align-items: center; gap: 14px; padding: 14px 18px; border-radius: 14px; background: ${isReviewed ? "var(--soft)" : "#fff"}; border: 1px solid var(--line); opacity: ${isReviewed ? "0.75" : "1"};">
                        <span class="ic-circle ic-${alt.tone}" style="width: 40px; height: 40px;">
                            <span data-icon="${iconName}" data-size="20"></span>
                        </span>
                        <div style="flex: 1; min-width: 0;">
                            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                <strong style="font-size: 15px; color: var(--ink);">${alt.title}</strong>
                                <span class="pill pill-${alt.tone} pill-sm">${alt.value}</span>
                                ${isReviewed ? `<span class="pill pill-offline pill-sm">${t("alerts.reviewed")}</span>` : ""}
                            </div>
                            <div style="font-size: 13px; color: var(--ink-3); margin-top: 3px;">
                                ${alt.sub} · <span class="num">${alt.time}</span>
                            </div>
                        </div>
                        <div style="display: flex; gap: 8px;">
                            <button type="button" class="btn btn-secondary btn-sm alt-locate-btn" data-tree-id="${alt.treeId}">
                                <span data-icon="map-pin" data-size="15"></span>
                                <span>${t("alerts.locate")}</span>
                            </button>
                            <button type="button" class="btn btn-secondary btn-sm alt-review-btn" data-alt-id="${alt.id}">
                                <span data-icon="${isReviewed ? "rotate-ccw" : "check"}" data-size="15"></span>
                                <span>${isReviewed ? t("alerts.unmark") : t("alerts.markReviewed")}</span>
                            </button>
                        </div>
                    </div>
                `;
            })
            .join("");

        // Attach listeners for locate and review
        container.querySelectorAll(".alt-locate-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                const tid = btn.getAttribute("data-tree-id");
                const tree = state.trees.find((t) => t.tree_id === tid);
                if (tree) {
                    switchTab("dashboard");
                    selectTree(tree);
                }
            });
        });

        container.querySelectorAll(".alt-review-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                const aid = btn.getAttribute("data-alt-id");
                if (state.reviewedAlerts.has(aid)) {
                    state.reviewedAlerts.delete(aid);
                } else {
                    state.reviewedAlerts.add(aid);
                }
                renderAlertsView();
            });
        });

        window.KuruIcons.hydrate(container);
    }

    function exportAlertsCSV() {
        const alerts = generateAlertsData();
        const headers = ["Alert ID", "Palm ID", "Node ID", "Type", "Details", "Time", "Status"];
        const rows = alerts.map((a) => [
            a.id,
            a.treeId,
            a.nodeId,
            a.type,
            `"${a.value}"`,
            a.time,
            state.reviewedAlerts.has(a.id) ? "Reviewed" : "Active",
        ]);

        const csvContent =
            "data:text/csv;charset=utf-8," +
            [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute(
            "download",
            `kuru_kuru_alerts_${new Date().toISOString().slice(0, 10)}.csv`
        );
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
})();