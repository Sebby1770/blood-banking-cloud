# Data Schema

Models live in `backend/src/models/`. Sequelize creates the underlying tables
automatically — this doc describes the logical schema.

## Donors

| Column          | Type        | Notes                          |
| --------------- | ----------- | ------------------------------ |
| id              | INTEGER PK  | auto-increment                 |
| name            | STRING      | required                       |
| email           | STRING      | unique, required, validated    |
| phone           | STRING      | required                       |
| bloodGroup      | ENUM(8)     | A+/A-/B+/B-/AB+/AB-/O+/O-      |
| city            | STRING      | required                       |
| lastDonatedAt   | DATETIME    | nullable                       |
| available       | BOOLEAN     | default true                   |
| createdAt       | DATETIME    | auto                           |
| updatedAt       | DATETIME    | auto                           |

## Hospitals

| Column        | Type       | Notes                  |
| ------------- | ---------- | ---------------------- |
| id            | INTEGER PK |                        |
| name          | STRING     | required               |
| city          | STRING     | required               |
| contactEmail  | STRING     | required, validated    |
| contactPhone  | STRING     | required               |

## BloodInventories

One row per blood group. `units` is the sum of non-expired `InventoryLots`.

| Column      | Type       | Notes                |
| ----------- | ---------- | -------------------- |
| id          | INTEGER PK |                      |
| bloodGroup  | ENUM(8)    | unique               |
| units       | INTEGER    | default 0, ≥ 0       |

## InventoryLots

Dated (or undated manual) batches. Expired lots stay on the table but are
excluded from `BloodInventory.units`.

| Column       | Type        | Notes                                      |
| ------------ | ----------- | ------------------------------------------ |
| id           | INTEGER PK  |                                            |
| bloodGroup   | ENUM(8)     |                                            |
| units        | INTEGER     | remaining in this lot                      |
| collectedAt  | DATETIME    | null for undated manual adjustments        |
| expiresAt    | DATETIME    | collectedAt + 42 days, or null if undated  |
| source       | STRING      | `donation` / `manual` / `seed`             |

## BloodRequests

| Column        | Type        | Notes                                     |
| ------------- | ----------- | ----------------------------------------- |
| id            | INTEGER PK  |                                           |
| patientName   | STRING      | required                                  |
| bloodGroup    | ENUM(8)     |                                           |
| unitsNeeded   | INTEGER     | default 1                                 |
| urgency       | ENUM        | low / medium / high / critical            |
| status        | ENUM        | open / matched / fulfilled / cancelled    |
| hospitalId    | INTEGER FK  | → Hospitals.id                            |
| fulfilledAt   | DATETIME    | set when status becomes fulfilled; null otherwise |

## Donations

| Column       | Type        | Notes                       |
| ------------ | ----------- | --------------------------- |
| id           | INTEGER PK  |                             |
| donorId      | INTEGER FK  | → Donors.id                 |
| bloodGroup   | ENUM(8)     | denormalised from donor     |
| units        | INTEGER     | default 1                   |
| donatedAt    | DATETIME    | default NOW                 |

## Campaigns

| Column       | Type        | Notes                                      |
| ------------ | ----------- | ------------------------------------------ |
| id           | INTEGER PK  |                                            |
| name         | STRING      | required                                   |
| city         | STRING      | required                                   |
| bloodGroup   | ENUM        | eight groups or `any`                      |
| targetUnits  | INTEGER     | default 10                                 |
| scheduledAt  | DATETIME    | required                                   |
| status       | ENUM        | planned / active / completed / cancelled   |
| notes        | TEXT        | nullable                                   |

## Appointments

| Column       | Type        | Notes                          |
| ------------ | ----------- | ------------------------------ |
| id           | INTEGER PK  |                                |
| campaignId   | INTEGER FK  | → Campaigns.id                 |
| name         | STRING      | required                       |
| email        | STRING      | required, validated            |
| slot         | DATETIME    | ISO datetime                   |
| status       | ENUM        | booked / cancelled             |

## Relationships

- `Hospital` 1—N `BloodRequest` (`hospital`/`requests` aliases)
- `Donor` 1—N `Donation` (`donor`/`donations` aliases)
- `Campaign` 1—N `Appointment` (`campaign`/`appointments` aliases)
