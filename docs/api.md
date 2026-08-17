# API Reference

Base URL: `http://localhost:4000` in development.
All requests/responses are JSON.

## Health

```http
GET /api/health
→ 200 { "status": "ok", "service": "blood-banking-api" }
```

## Donors

```http
GET    /api/donors?bloodGroup=O+&city=Mumbai&available=true
GET    /api/donors/:id
POST   /api/donors      { name, email, phone, bloodGroup, city }
PATCH  /api/donors/:id  { ...partial }
DELETE /api/donors/:id
```

`bloodGroup` ∈ `A+ A- B+ B- AB+ AB- O+ O-`.

## Hospitals

```http
GET    /api/hospitals
GET    /api/hospitals/:id
POST   /api/hospitals  { name, city, contactEmail, contactPhone }
```

## Inventory

```http
GET   /api/inventory                                  # units per group + expiringSoon / expired
GET   /api/inventory/lots?bloodGroup=O+               # dated lots in FIFO order
POST  /api/inventory/adjust  { bloodGroup, delta }    # delta can be negative
POST  /api/inventory/sweep                            # destroy expired lots, log write-off, resync
GET   /api/inventory/check-thresholds                 # fires SNS alerts for low groups
```

`GET /api/inventory` returns `expiringSoon` (units expiring within 7 days) and
`expired` (units past the 42-day shelf, excluded from `units`).

`BloodInventory.units` is always the **sum of non-expired lots**.

**Adjust contract (unchanged body):** `{ bloodGroup, delta }`.
- `delta > 0` merges into an undated `source=manual` lot that does not expire.
- `delta < 0` deducts FIFO from non-expired lots (earliest expiry first) and
  floors at zero usable units.

The `delta` endpoint also automatically publishes a low-stock alert if the new
balance falls below `LOW_STOCK_THRESHOLD`.

`POST /api/inventory/sweep` destroys lots past the 42-day shelf, logs activity
type `lots_expired` with the unit count written off, and resyncs
`BloodInventory.units`. FIFO deduct and request fulfill wrap lot writes in a
Sequelize transaction so a crash mid-loop does not leave a partial deduct.

## Requests

```http
GET   /api/requests?status=open
POST  /api/requests           { patientName, bloodGroup, unitsNeeded, urgency, hospitalId }
POST  /api/requests/:id/fulfill
```

`POST /api/requests` returns:

```json
{
  "request": { ... },
  "matchedDonors": [ { "id": 7, "name": "Asha Patel", "bloodGroup": "O+", ... } ]
}
```

Matching uses standard whole-blood compatibility (e.g. an `A+` recipient
matches `O-`, `O+`, `A-`, `A+` donors). Optional `city` is a **preference
only** — compatible donors in other cities are never dropped. Each match
includes `sameCity` and `matchRank` (`2` exact, `1` compatible). Sort is
same-city first, then rank descending, then `lastDonatedAt` ascending.

`POST /api/requests/:id/fulfill` deducts FIFO from non-expired lots of the
requested group inside a transaction, stamps `fulfilledAt`, and returns 409
if there are not enough good units.

## Donations

```http
GET   /api/donations
POST  /api/donations  { donorId, units }
```

Recording a donation creates a dated inventory lot (`collectedAt` today,
`expiresAt` +42 days), increments usable stock, and stamps `lastDonatedAt`
on the donor.

## Campaigns

```http
GET    /api/campaigns?status=active
POST   /api/campaigns  { name, city, bloodGroup, targetUnits, scheduledAt }
GET    /api/campaigns/:id/appointments
POST   /api/campaigns/:id/appointments  { name, email, slot }
GET    /api/campaigns/:id/appointments/:apptId/ics
GET    /api/appointments/:id.ics
```

`GET .../appointments` also returns three generated evening slots (17:00, 18:00,
19:00 local) on the campaign date. No email is sent.

ICS endpoints return `text/calendar` (`VCALENDAR`) for that booked slot.

## Analytics

```http
GET /api/analytics/summary
→ {
    "totalUnits": 55,
    "totalDonations": 12,
    "openRequests": 2,
    "lowStock": [{ "bloodGroup": "AB-", "units": 1 }],
    "threshold": 5
  }

GET /api/analytics/days-of-stock
→ [
    { "bloodGroup": "O+", "onHand": 18, "outboundLast30Days": 3,
      "avgDailyDemand": 0.1, "daysOfStock": 180, "usedFallback": true }
  ]

GET /api/analytics/trends
→ [
    { "month": "2026-03", "bloodGroup": "O+", "donations": 2, "units": 2 },
    ...
  ]
```
