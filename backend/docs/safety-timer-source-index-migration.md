# Safety Timer Source Index Migration (EmergencyEvent)

## Change

`EmergencyEvent` now includes an optional idempotency/reference field:

- `sourceSafetyTimer`: ObjectId ref `SafetyTimer` (optional; **omitted** for ordinary manual SOS events)
- **Do not store an explicit `null`** for ordinary events. The schema has no default for this field.

And a unique **partial** index (DB-enforced idempotency for timer-generated events):

- key: `{ sourceSafetyTimer: 1 }`
- options:
  - `unique: true`
  - `partialFilterExpression: { sourceSafetyTimer: { $type: "objectId" } }`
  - `name: "uniq_source_safety_timer"`

Purpose: at most one `EmergencyEvent` per SafetyTimer. The partial filter indexes only real ObjectId values, so ordinary SOS events (field missing) are excluded and cannot collide.

## Why migration/verification is required

- If the target collection already contains multiple `EmergencyEvent` docs with the same non-null `sourceSafetyTimer`, index creation will fail.
- If existing ordinary SOS docs were stored with explicit `sourceSafetyTimer: null` (from an earlier unsafe schema shape), they do **not** block this partial index (null is not `$type: "objectId"`), but they should be cleaned up for consistency.
- The app now sets `sourceSafetyTimer` only for timer-generated events and handles E11000 duplicate-key conflicts for this index as idempotent reuse (with ownership/link safety checks). Real race safety still requires the DB index.

## Safe index-replacement procedure (isolated/staging DB first)

> **Warning:** Dropping and recreating an index must be planned and performed during a reviewed migration window. Dropping an index is **not** risk-free (it can affect query performance and removes DB-level uniqueness protection until the replacement is created/verified). Do not run this against production without review/backup.

1. Inspect the existing index (if any) and its options:

```js
db.emergencyevents.getIndexes()
```

Confirm whether `uniq_source_safety_timer` exists and whether it is the old unsafe sparse index or the expected partial unique index.

2. Check for duplicate non-null `sourceSafetyTimer` values (these block unique index creation):

```js
db.emergencyevents.aggregate([
  { $match: { sourceSafetyTimer: { $type: "objectId" } } },
  { $group: { _id: "$sourceSafetyTimer", ids: { $push: "$_id" }, count: { $sum: 1 } } },
  { $match: { count: { $gt: 1 } } }
])
```

If duplicates exist, resolve them safely **before** creating the new index. Do **not** blindly delete records.

Recommended resolution approach (manual/reviewed):
- Identify which duplicate is the canonical event (prefer the one referenced by `SafetyTimer.sosEvent`; otherwise earliest `createdAt/_id`).
- Preserve canonical event and its notification/audit records.
- For non-canonical duplicates, inspect whether they were linked/notified before removal/merge; only remove after review.
- Re-run the duplicate query until it returns no results.

3. Optional consistency check for explicit nulls (should be absent after correction):

```js
db.emergencyevents.countDocuments({ sourceSafetyTimer: null })
```

If explicit nulls exist, prefer an unset migration (reviewed, isolated/staging first):

```js
db.emergencyevents.updateMany(
  { sourceSafetyTimer: null },
  { $unset: { sourceSafetyTimer: "" } }
)
```

4. If the old sparse `uniq_source_safety_timer` index exists, explicitly drop it before creating the replacement (same name, different options will conflict):

```js
db.emergencyevents.dropIndex("uniq_source_safety_timer")
```

Only do this during the reviewed migration window and after confirming step 1 results.

5. Create the new partial unique index (after checks/cleanup/drop-if-needed):

```js
db.emergencyevents.createIndex(
  { sourceSafetyTimer: 1 },
  {
    unique: true,
    partialFilterExpression: { sourceSafetyTimer: { $type: "objectId" } },
    name: "uniq_source_safety_timer"
  }
)
```

6. Verify the resulting index:

```js
db.emergencyevents.getIndexes()
```

Expected: an index named `uniq_source_safety_timer` on `sourceSafetyTimer` with `unique: true` and the `partialFilterExpression` shown above (no `sparse: true`).

## Operational notes

- Do **not** run cleanup/index creation against production without a reviewed backup/maintenance window.
- Do **not** use production credentials/data for local verification in this task.
- Mongoose `autoIndex` may be disabled in some environments; create the index explicitly during deployment/migration.
- Existing ordinary SOS events without `sourceSafetyTimer` remain valid because the index is partial (`$type: "objectId"` only).
