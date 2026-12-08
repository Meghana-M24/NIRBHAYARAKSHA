# Safety Timer Notification Index Migration

## Change

`EmergencyNotification` now defines a unique compound index:

- key: `{ event: 1, contactPhone: 1 }`
- name: `uniq_event_contact_phone`

Purpose: prevent duplicate simulated notification records for the same emergency event/contact during retries or concurrent recovery.

## Why a migration/cleanup is required

If the target MongoDB collection already contains duplicate documents for the same `event` + `contactPhone` pair, creating this unique index will fail.

The application code now uses atomic upserts (`$setOnInsert`) and also handles duplicate-key errors safely, but the database index is required for real race safety.

## Pre-deploy checks (run against an isolated/staging DB first)

1. Check for duplicates:

```js
db.emergencynotifications.aggregate([
  { $group: { _id: { event: "$event", contactPhone: "$contactPhone" }, ids: { $push: "$_id" }, count: { $sum: 1 } } },
  { $match: { count: { $gt: 1 } } }
])
```

2. If duplicates exist, clean them up before index creation. Keep the earliest/canonical record per `(event, contactPhone)` and remove extras.

Example cleanup approach (review before running):

```js
db.emergencynotifications.aggregate([
  { $sort: { createdAt: 1, _id: 1 } },
  { $group: { _id: { event: "$event", contactPhone: "$contactPhone" }, keep: { $first: "$_id" }, ids: { $push: "$_id" }, count: { $sum: 1 } } },
  { $match: { count: { $gt: 1 } } }
]).forEach((g) => {
  const removeIds = g.ids.filter((id) => String(id) !== String(g.keep));
  if (removeIds.length > 0) {
    db.emergencynotifications.deleteMany({ _id: { $in: removeIds } });
  }
});
```

3. If an index with the same name already exists but has different options/keys (conflicting index), inspect it first:

```js
db.emergencynotifications.getIndexes()
```

If `uniq_event_contact_phone` exists and does **not** match `{ event: 1, contactPhone: 1 }` with `unique: true`, plan a reviewed migration window. Drop the old index only after confirming duplicate cleanup (step 2) is complete and after backup/review:

```js
db.emergencynotifications.dropIndex("uniq_event_contact_phone")
```

> Dropping an index removes uniqueness/performance protection until recreated; do not do this unreviewed in production.

4. Create the index (after cleanup and any required conflicting-index drop):

```js
db.emergencynotifications.createIndex(
  { event: 1, contactPhone: 1 },
  { unique: true, name: "uniq_event_contact_phone" }
)
```

5. Verify the resulting index:

```js
db.emergencynotifications.getIndexes()
```

Expected: an index named `uniq_event_contact_phone` on `{ event: 1, contactPhone: 1 }` with `unique: true`.

## Operational notes

- Do **not** run cleanup/index creation against production without a reviewed backup/maintenance window.
- Mongoose `autoIndex` may be disabled in some environments; do not rely on application startup to create the unique index in production.
- This index enforces one notification record per event/contact (current model). If future requirements add multiple channels per contact, the index must be revisited (e.g. include `channel`).
