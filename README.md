# Smart Farm Alert System

Backend that turns soil moisture and temperature readings into watering alerts for maize on loam soil. Readings are currently simulated.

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

## Not done yet

- Dashboard and service worker
- An endpoint for the current status
- Authentication: anyone who knows a `farmId` can read its stream or post to it
