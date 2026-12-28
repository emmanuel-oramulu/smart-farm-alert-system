const STORAGE_KEYS = {
  settings: "fieldnote.settings.v1",
  deviceId: "fieldnote.device-id.v1",
};
const MAX_HISTORY = 72;
const MAX_ALERTS = 30;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SEVERITIES = new Set(["critical", "warning", "ok"]);

const elements = Object.fromEntries([
  "connection-pill", "connection-label", "farm-label", "current-date",
  "status-banner", "status-symbol", "status-kicker", "status-title", "status-message", "status-time",
  "soil-value", "soil-caption", "soil-bar", "temp-value", "temp-caption", "temp-bar",
  "reading-time", "reading-origin", "chart-latest", "moisture-chart", "chart-area", "chart-line",
  "chart-points", "chart-empty", "chart-desc", "alert-count", "alert-counter", "alert-list",
  "reading-form", "soil-input", "temp-input", "submit-reading", "reading-feedback",
  "notification-button", "notification-feedback", "settings-form", "api-url", "farm-id",
  "vapid-key", "settings-feedback", "toast-region",
].map((id) => [id, document.getElementById(id)]));

let settings = readStored(STORAGE_KEYS.settings, {});
let eventStream;
let history = [];
let alerts = [];
let latestReading;
let toastTimer;

function readStored(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch (error) {
    console.warn("Could not read dashboard data from this browser.", error);
    return fallback;
  }
}

function writeStored(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn("Could not save dashboard data in this browser.", error);
    showToast("This browser could not save your settings or local reading history.", "error");
    return false;
  }
}

function defaultApiUrl() {
  if (["localhost", "127.0.0.1", "::1"].includes(location.hostname)) {
    return `${location.protocol}//${location.hostname === "::1" ? "[::1]" : location.hostname}:2027`;
  }
  return location.origin;
}

function apiBaseUrl() {
  const value = typeof settings.apiUrl === "string" && settings.apiUrl.trim()
    ? settings.apiUrl.trim()
    : defaultApiUrl();
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("The API URL must use HTTP or HTTPS.");
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("The API URL must not include credentials, a query string, or a fragment.");
  }
  return url.href.replace(/\/+$/, "");
}

function validFarmId(value) {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function showToast(message, kind = "success") {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.dataset.kind = kind;
  toast.textContent = message;
  elements["toast-region"].replaceChildren(toast);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.remove(), 4800);
}

function setConnection(state, label) {
  elements["connection-pill"].dataset.state = state;
  elements["connection-label"].textContent = label;
}

function setFeedback(element, message, kind = "success") {
  element.textContent = message;
  element.dataset.kind = kind;
}

function farmStorageKey(kind, farmId) {
  return `fieldnote.${kind}.v1.${farmId}`;
}

function formatTime(value, options = {}) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return new Intl.DateTimeFormat(undefined, {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit", ...options,
  }).format(date);
}

function formatRelativeTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  const elapsed = Math.max(0, Date.now() - date.getTime());
  if (elapsed < 60_000) return "Just now";
  if (elapsed < 3_600_000) return `${Math.floor(elapsed / 60_000)} min ago`;
  if (elapsed < 86_400_000) return `${Math.floor(elapsed / 3_600_000)} hr ago`;
  return formatTime(value, { year: "numeric" });
}

function setStatus(alert, { cached = false } = {}) {
  const severityCopy = {
    critical: { kicker: "CRITICAL FIELD ALERT", title: "Your crop needs attention", color: "#bf544a" },
    warning: { kicker: "FIELD CONDITIONS CHANGING", title: "Keep an eye on your crop", color: "#b97824" },
    ok: { kicker: "FIELD CONDITIONS LOOK GOOD", title: "Your crop is in a good place", color: "#438253" },
  };
  const copy = severityCopy[alert.severity];
  elements["status-banner"].dataset.severity = cached ? "cached" : alert.severity;
  elements["status-kicker"].textContent = cached ? `LAST KNOWN · ${copy.kicker}` : copy.kicker;
  elements["status-title"].textContent = copy.title;
  elements["status-message"].textContent = `${alert.message} · Soil ${alert.soil}% · Air ${alert.temp}°C${cached ? " · Reconnect for live updates." : ""}`;
  elements["status-time"].textContent = `${cached ? "Saved " : ""}${formatRelativeTime(alert.triggeredAt)}`;
  elements["status-symbol"].style.color = copy.color;
}

function clearStatus() {
  elements["status-banner"].dataset.severity = "unknown";
  elements["status-kicker"].textContent = "WAITING FOR FIELD DATA";
  elements["status-title"].textContent = "Connect your farm to get started";
  elements["status-message"].textContent = "When the sensor reports a change in conditions, its latest alert will appear here.";
  elements["status-time"].textContent = "No readings yet";
  elements["status-symbol"].style.color = "";
}

function showLatestReading(reading, origin) {
  latestReading = reading;
  elements["soil-value"].textContent = Number(reading.soil).toFixed(1);
  elements["temp-value"].textContent = Number(reading.temp).toFixed(1);
  elements["soil-bar"].style.width = `${Math.max(0, Math.min(100, Number(reading.soil)))}%`;
  elements["temp-bar"].style.width = `${Math.max(0, Math.min(100, (Number(reading.temp) + 50) / 150 * 100))}%`;
  elements["soil-caption"].textContent = Number(reading.soil) < 20.5 ? "Below the 20.5% alert threshold" : "Latest recorded soil moisture";
  elements["temp-caption"].textContent = Number(reading.temp) >= 35 ? "At or above the 35°C alert threshold" : "Latest recorded air temperature";
  elements["reading-time"].textContent = formatTime(reading.readAt, { year: undefined }).replace(/, \d{4}/, "");
  elements["reading-origin"].textContent = origin;
  elements["chart-latest"].textContent = `${Number(reading.soil).toFixed(1)}%`;
}

function recordReading(reading, origin) {
  const entry = {
    soil: Number(reading.soil),
    temp: Number(reading.temp),
    readAt: reading.readAt,
    origin,
  };
  history = [...history, entry]
    .filter((item) => Number.isFinite(item.soil) && Number.isFinite(item.temp) && !Number.isNaN(Date.parse(item.readAt)))
    .sort((a, b) => Date.parse(a.readAt) - Date.parse(b.readAt))
    .slice(-MAX_HISTORY);
  if (settings.farmId) writeStored(farmStorageKey("readings", settings.farmId), history);
  const latest = history.at(-1);
  showLatestReading(latest, latest.origin || "Saved on this device");
  renderChart();
}

function renderChart() {
  const svg = elements["moisture-chart"];
  const area = elements["chart-area"];
  const line = elements["chart-line"];
  const points = elements["chart-points"];
  const empty = elements["chart-empty"];
  const valid = history.filter((entry) => Number.isFinite(entry.soil) && !Number.isNaN(Date.parse(entry.readAt)));
  empty.style.display = valid.length ? "none" : "";
  elements["chart-desc"].textContent = valid.length
    ? `${valid.length} soil moisture ${valid.length === 1 ? "reading" : "readings"} recorded on this device.`
    : "Readings submitted on this device appear here. No historical readings are available yet.";
  area.setAttribute("d", "");
  line.setAttribute("d", "");
  points.replaceChildren();
  if (!valid.length) return;

  const left = 44;
  const right = 623;
  const top = 27;
  const bottom = 158;
  const minTime = Date.parse(valid[0].readAt);
  const maxTime = Date.parse(valid[valid.length - 1].readAt);
  const duration = maxTime - minTime;
  const coordinates = valid.map((entry, index) => {
    const x = valid.length === 1 || duration === 0
      ? left + (right - left) * index / Math.max(1, valid.length - 1)
      : left + (Date.parse(entry.readAt) - minTime) / duration * (right - left);
    const y = bottom - Math.max(0, Math.min(100, entry.soil)) / 100 * (bottom - top);
    return { x, y, entry };
  });
  const path = coordinates.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  line.setAttribute("d", path);
  area.setAttribute("d", `${path} L${coordinates.at(-1).x.toFixed(1)},${bottom} L${coordinates[0].x.toFixed(1)},${bottom} Z`);
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  const gradient = document.createElementNS("http://www.w3.org/2000/svg", "linearGradient");
  gradient.id = "chart-fill";
  gradient.setAttribute("x1", "0");
  gradient.setAttribute("x2", "0");
  gradient.setAttribute("y1", "0");
  gradient.setAttribute("y2", "1");
  const start = document.createElementNS("http://www.w3.org/2000/svg", "stop");
  start.setAttribute("offset", "0%");
  start.setAttribute("stop-color", "#78aa80");
  start.setAttribute("stop-opacity", ".18");
  const end = document.createElementNS("http://www.w3.org/2000/svg", "stop");
  end.setAttribute("offset", "100%");
  end.setAttribute("stop-color", "#78aa80");
  end.setAttribute("stop-opacity", "0");
  gradient.append(start, end);
  defs.append(gradient);
  svg.querySelector("defs")?.remove();
  svg.prepend(defs);
  for (const point of coordinates.slice(-12)) {
    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("class", "chart-point");
    circle.setAttribute("cx", point.x.toFixed(1));
    circle.setAttribute("cy", point.y.toFixed(1));
    circle.setAttribute("r", "3.5");
    circle.setAttribute("aria-label", `${point.entry.soil}% at ${formatTime(point.entry.readAt)}`);
    points.append(circle);
  }
}

function renderAlerts() {
  const count = alerts.length;
  elements["alert-count"].textContent = String(count);
  elements["alert-counter"].textContent = String(count);
  if (!count) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const icon = document.createElement("span");
    icon.className = "empty-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "✳";
    const title = document.createElement("strong");
    title.textContent = "All quiet for now";
    const detail = document.createElement("span");
    detail.textContent = "New alerts will appear here when field conditions change.";
    empty.append(icon, title, detail);
    elements["alert-list"].replaceChildren(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  for (const alert of alerts) {
    const item = document.createElement("article");
    item.className = "alert-item";
    item.dataset.severity = alert.severity;
    const severity = document.createElement("span");
    severity.className = "alert-severity";
    severity.setAttribute("aria-hidden", "true");
    const content = document.createElement("div");
    content.className = "alert-content";
    const message = document.createElement("strong");
    message.textContent = alert.message;
    const time = document.createElement("span");
    time.textContent = formatRelativeTime(alert.triggeredAt);
    const values = document.createElement("span");
    values.className = "alert-values";
    values.textContent = `${alert.soil}% · ${alert.temp}°C`;
    content.append(message, time);
    item.append(severity, content, values);
    fragment.append(item);
  }
  elements["alert-list"].replaceChildren(fragment);
}

function validAlert(alert) {
  return alert && SEVERITIES.has(alert.severity)
    && typeof alert.message === "string"
    && Number.isFinite(alert.soil) && alert.soil >= 0 && alert.soil <= 100
    && Number.isFinite(alert.temp) && alert.temp >= -50 && alert.temp <= 100
    && typeof alert.triggeredAt === "string" && !Number.isNaN(Date.parse(alert.triggeredAt))
    && typeof alert.readAt === "string" && !Number.isNaN(Date.parse(alert.readAt))
    && alert.farmId === settings.farmId;
}

function handleAlert(alert) {
  if (!validAlert(alert)) {
    console.warn("Ignored an alert with an unexpected or invalid payload.");
    showToast("The API sent an alert the dashboard couldn't read.", "error");
    return;
  }
  alerts = [alert, ...alerts.filter((item) => item.triggeredAt !== alert.triggeredAt)].slice(0, MAX_ALERTS);
  writeStored(farmStorageKey("alerts", settings.farmId), alerts);
  renderAlerts();
  setStatus(alert);
  recordReading(alert, "Latest alert reading");
}

function loadFarmData(farmId) {
  history = readStored(farmStorageKey("readings", farmId), []);
  alerts = readStored(farmStorageKey("alerts", farmId), []);
  if (!Array.isArray(history)) history = [];
  if (!Array.isArray(alerts)) alerts = [];
  history = history.filter((item) => item && Number.isFinite(item.soil) && Number.isFinite(item.temp) && !Number.isNaN(Date.parse(item.readAt))).slice(-MAX_HISTORY);
  alerts = alerts.filter(validAlert).slice(0, MAX_ALERTS);
  latestReading = history.at(-1);
  renderAlerts();
  renderChart();
  if (alerts[0]) setStatus(alerts[0], { cached: true });
  else clearStatus();
  if (latestReading) showLatestReading(latestReading, "Saved on this device");
  else {
    elements["soil-value"].textContent = "—";
    elements["temp-value"].textContent = "—";
    elements["soil-bar"].style.width = "0%";
    elements["temp-bar"].style.width = "0%";
    elements["soil-caption"].textContent = "Waiting for first reading";
    elements["temp-caption"].textContent = "Waiting for first reading";
    elements["reading-time"].textContent = "—";
    elements["reading-origin"].textContent = "No reading on this device";
    elements["chart-latest"].textContent = "—";
  }
}

function connectStream() {
  eventStream?.close();
  if (!settings.farmId) {
    setConnection("offline", "Not connected");
    return;
  }
  if (!validFarmId(settings.farmId)) {
    setConnection("offline", "Check farm ID");
    return;
  }
  let baseUrl;
  try {
    baseUrl = apiBaseUrl();
  } catch (error) {
    setConnection("offline", "Check API URL");
    setFeedback(elements["settings-feedback"], error.message, "error");
    return;
  }
  const url = new URL(`${baseUrl}/api/v1/alerts/stream`);
  url.searchParams.set("farmId", settings.farmId);
  setConnection("reconnecting", "Connecting…");
  eventStream = new EventSource(url);
  eventStream.onopen = () => setConnection("connected", "Live");
  eventStream.onerror = () => setConnection("reconnecting", "Reconnecting");
  eventStream.onmessage = (event) => {
    let payload;
    try {
      payload = JSON.parse(event.data);
    } catch (error) {
      console.warn("Ignored malformed data from the farm alert stream.", error);
      showToast("The alert stream sent unreadable data.", "error");
      return;
    }
    if (payload?.message === "success") return;
    handleAlert(payload);
  };
}

async function apiRequest(path, options) {
  const url = new URL(`${apiBaseUrl()}/api/v1/${path}`);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const details = Array.isArray(body?.errors)
        ? body.errors.map((item) => item.message).filter(Boolean).join(" ")
        : "";
      throw new Error(details || body?.message || `Request failed (HTTP ${response.status}).`);
    }
    return body;
  } catch (error) {
    if (error.name === "AbortError") throw new Error("The API request timed out. Check your connection and try again.");
    if (error instanceof TypeError) throw new Error("Could not reach the API. Check the URL, network, and API CORS settings.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

elements["reading-form"].addEventListener("submit", async (event) => {
  event.preventDefault();
  const feedback = elements["reading-feedback"];
  if (!validFarmId(settings.farmId)) {
    setFeedback(feedback, "Enter a valid farm UUID in Farm settings before sending a reading.", "error");
    return;
  }
  const soil = Number(elements["soil-input"].value);
  const temp = Number(elements["temp-input"].value);
  if (!Number.isFinite(soil) || soil < 0 || soil > 100 || !Number.isFinite(temp) || temp < -50 || temp > 100) {
    setFeedback(feedback, "Enter soil moisture from 0 to 100 and temperature from -50 to 100°C.", "error");
    return;
  }
  const button = elements["submit-reading"];
  button.disabled = true;
  button.textContent = "Sending…";
  setFeedback(feedback, "");
  const reading = { farmId: settings.farmId, readAt: new Date().toISOString(), soil, temp };
  try {
    const result = await apiRequest("readings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reading),
    });
    if (result?.success !== true) throw new Error("The API did not confirm the reading.");
    recordReading(reading, "Submitted from this device");
    setFeedback(feedback, "Reading accepted. The API sends a live alert when severity changes.");
    showToast("Your sensor reading was accepted.");
    elements["reading-form"].reset();
  } catch (error) {
    setFeedback(feedback, error.message, "error");
  } finally {
    button.disabled = false;
    button.innerHTML = 'Send to farm <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-7-7 7 7-7 7"/></svg>';
  }
});

elements["settings-form"].addEventListener("submit", (event) => {
  event.preventDefault();
  const apiUrl = elements["api-url"].value.trim().replace(/\/+$/, "");
  const farmId = elements["farm-id"].value.trim();
  const vapidKey = elements["vapid-key"].value.trim();
  const feedback = elements["settings-feedback"];
  if (!validFarmId(farmId)) {
    setFeedback(feedback, "Enter a valid farm UUID.", "error");
    elements["farm-id"].focus();
    return;
  }
  try {
    const parsedUrl = new URL(apiUrl || defaultApiUrl());
    if (!["http:", "https:"].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password || parsedUrl.search || parsedUrl.hash) {
      throw new Error("Use an HTTP(S) API origin without credentials, a query, or a fragment.");
    }
    if (parsedUrl.pathname !== "/") throw new Error("Enter only the API origin, without a path such as /api/v1.");
    if (location.protocol === "https:" && parsedUrl.protocol !== "https:") {
      throw new Error("An HTTPS dashboard can only connect to an HTTPS API.");
    }
    settings = { apiUrl: parsedUrl.origin, farmId, vapidKey };
    writeStored(STORAGE_KEYS.settings, settings);
    elements["farm-label"].textContent = farmId;
    loadFarmData(farmId);
    connectStream();
    setFeedback(feedback, "Settings saved on this device.");
    showToast("Farm settings saved. Connecting to the alert stream.");
  } catch (error) {
    setFeedback(feedback, error.message, "error");
  }
});

async function enableNotifications() {
  const feedback = elements["notification-feedback"];
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    setFeedback(feedback, "Push notifications are not supported in this browser.", "error");
    return;
  }
  if (!validFarmId(settings.farmId)) {
    setFeedback(feedback, "Save a valid farm ID in Farm settings first.", "error");
    return;
  }
  if (!settings.vapidKey) {
    setFeedback(feedback, "Add your API's VAPID public key in Farm settings first.", "error");
    return;
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setFeedback(feedback, permission === "denied"
        ? "Notifications are blocked in browser settings."
        : "Notification permission was not granted.", "error");
      return;
    }
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const applicationServerKey = decodeBase64Url(settings.vapidKey);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
    }
    const deviceId = getDeviceId();
    const result = await apiRequest("push-subscriptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ farmId: settings.farmId, deviceId, subs: subscription.toJSON() }),
    });
    if (result?.success !== true) throw new Error("The API did not confirm this device subscription.");
    setFeedback(feedback, "Notifications are enabled for this device.");
    elements["notification-button"].textContent = "Notifications enabled";
    elements["notification-button"].disabled = true;
  } catch (error) {
    setFeedback(feedback, error.message || "Could not enable notifications.", "error");
  }
}

function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function getDeviceId() {
  const existing = readStored(STORAGE_KEYS.deviceId, "");
  if (validFarmId(existing)) return existing;
  if (!crypto.randomUUID) throw new Error("Secure random IDs are not available in this browser.");
  const deviceId = crypto.randomUUID();
  writeStored(STORAGE_KEYS.deviceId, deviceId);
  return deviceId;
}

elements["notification-button"].addEventListener("click", enableNotifications);

function initialize() {
  elements["current-date"].textContent = new Intl.DateTimeFormat(undefined, {
    weekday: "short", month: "short", day: "numeric",
  }).format(new Date());
  elements["api-url"].value = settings.apiUrl || defaultApiUrl();
  elements["farm-id"].value = settings.farmId || "";
  elements["vapid-key"].value = settings.vapidKey || "";
  if (settings.farmId && validFarmId(settings.farmId)) {
    elements["farm-label"].textContent = settings.farmId;
    loadFarmData(settings.farmId);
    connectStream();
  } else {
    renderAlerts();
    renderChart();
    setConnection("offline", "Not connected");
  }
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.warn("Could not register the offline app shell.", error);
    });
  }
}

initialize();
