# Smart Farm Alert System

Backend that turns soil moisture and temperature readings into watering alerts for maize on loam soil. Readings are currently simulated.

The static dashboard in `frontend/` connects to this API for live severity-change alerts, sensor-reading submission, and optional browser push notifications. The browser keeps its recent readings and received alerts locally; the API currently has no endpoint for historical readings or the current status when a stream first opens.

## Setup

Run these from `backend/`.

```bash
npm install
npm run generate:key      # VAPID keys for Web Push
npm run db:migrate
npx tsx src/server.ts
```

`.env` (never commit it):

```
DATABASE_URL=
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
```

Checks:

```bash
npm run typecheck
npx tsx --test "src/**/*.test.ts"
```

## API

The examples use `http://localhost:2027`. All IDs are UUIDs.

### POST /api/v1/readings

Sent by the sensor.

```json
{
  "farmId": "ec85ad6e-d541-4f76-bfa4-5fe518a3d2e3",
  "readAt": "2026-12-27T00:00:00.000Z",
  "soil": 19.0,
  "temp": 36.0
}
```

- `soil`: 0 to 100 (%)
- `temp`: -50 to 100 (°C)
- `readAt`: UTC, no more than 5 minutes in the future

Returns `201` with `success`, `message` and the evaluated `alert`.

### GET /api/v1/alerts/stream?farmId={uuid}

Server-Sent Events. The first event is `{"message":"success"}`. After that, an alert is sent only when the farm's severity changes.

```js
const stream = new EventSource(`/api/v1/alerts/stream?farmId=${farmId}`);
stream.onmessage = (event) => {
  const data = JSON.parse(event.data);
  if (data.severity) showStatus(data); // your UI function
};
```

The stream does not replay the current status when it opens.

### POST /api/v1/push-subscriptions

Registers a device for notifications. `subs` is the browser's `PushSubscription`. Create `deviceId` once and keep it on the device.

```json
{
  "farmId": "<uuid>",
  "deviceId": "<uuid>",
  "subs": {
    "endpoint": "https://...",
    "expirationTime": null,
    "keys": { "p256dh": "...", "auth": "..." }
  }
}
```

Returns `201 {"success": true}`. Subscribing again with the same farm and device updates the record.

The dashboard needs the VAPID **public** key to subscribe. Its service worker receives `{ "title", "body", "url" }`.

### Validation errors

Status `400`:

```json
{
  "success": false,
  "message": "Invalid request",
  "errors": [{ "field": "farmId", "message": "..." }]
}
```

## Alert rules

Checked in order; the first match wins.

| Condition | Severity | Suggested colour |
|---|---|---|
| Soil below 16% | `critical` | Red |
| Soil below 20.5% and 35 °C or more | `warning` | Yellow |
| Soil below 20.5% | `warning` | Yellow |
| Otherwise | `ok` | Green |

The thresholds are untested on a real farm. Change them in `src/modules/readings/thresholds.ts`.

Notifications are sent when conditions get worse or recover to `ok`, not for repeats, `critical` to `warning`, or a first reading that is `ok`.

## Dashboard

Serve `frontend/` from a static host (or locally with `python3 -m http.server 4173 --directory frontend`) and open it in a browser. In **Farm settings**, set the API base URL (the API origin, without `/api/v1`) and the farm UUID used by the sensor. The local development API defaults to `http://localhost:2027`. Production deployments should serve the dashboard and API over HTTPS and configure the API's CORS policy to allow the dashboard origin.

Push notifications are optional. Provide the API's `VAPID_PUBLIC_KEY` in Farm settings, then enable notifications from the dashboard. The public key is safe to use in the browser; never expose `VAPID_PRIVATE_KEY`. Browser push requires HTTPS (localhost is allowed for development).

The dashboard's live status and alert list update only when the API publishes a severity change. The stream does not send an initial status, so a saved status is labeled as the last known status until a new event arrives. The chart and latest-reading cards use data submitted or received in that browser and are not a farm-wide history.

The API currently has no authentication. Do not expose it to untrusted users or the public internet until authentication and authorization are implemented.

## Not done yet

- An endpoint for the current status
- Authentication: anyone who knows a `farmId` can read its stream or post to it
