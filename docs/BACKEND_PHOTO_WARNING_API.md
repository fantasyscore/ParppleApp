# Photo Warnings: Backend API Spec

The mobile app already has the photo-warning flow built and calls the endpoints below. Build them to match this contract exactly (paths, field names, status codes and error `code` values). Account blocking is already live (see `ACCOUNT_BLOCK_INTEGRATION.md`). Reuse its patterns: the guard middleware, the socket event, push notifications and the response shape.

## How it works

1. An admin flags one or more of a user's photos, each with a reason, and sends a warning.
2. The flagged photos are hidden from other users straight away.
3. The user can't use the app until they **remove** each flagged photo and **upload a replacement**, then press **Done** (resolve).
4. A warning counts against the user for **90 days**. The app tells the user that after 3 warnings the account will be banned, but **the backend never blocks anyone automatically**. An admin decides and blocks the account by hand from the dashboard with the existing block API. Always issue the warning, even when the user already has 3 or more; `warningNumber` can go above `maxWarnings`.
5. A blocked account outranks a warning. If a user is both blocked and warned, the block check runs first.

All responses use the usual shape: `{ message, statusCode, success, data }`.

---

## Data model: `PhotoWarning`

```js
{
  _id,
  userId,                       // ref User
  warningNumber: 1,             // 1-based count of this user's non-cancelled warnings in the last 90 days, including this one
  maxWarnings: 3,
  status: "pending" | "resolved" | "cancelled",
  photos: [{
    _id,                        // id of this entry (NOT the asset id)
    imageId,                    // asset id of the flagged gallery photo
    url,                        // flagged photo url (only the owner sees it)
    reason: "nudity" | "banner_text_ad" | "child_safety" | "violence" | "not_you" | "no_face" | "other",
    reasonLabel,                // text shown to the user, e.g. "Nudity or sexual content"
    flaggedAt,
    status: "flagged" | "removed" | "replaced",
    removedAt, replacedAt,
    replacement: { imageId, url } | null
  }],
  rules: ["Clear face", "No child images", "No nudity"],   // chips shown under "Your next photo should have"
  note,                         // internal admin note, never sent to the app
  createdBy,                    // admin id
  createdAt, resolvedAt, cancelledAt,
  expiresAt                     // createdAt + 90 days
}
```

Each user has at most one `pending` warning. If the admin flags more photos while one is pending, add them to that warning; don't create a second one.

The **app-facing warning object** is the document above without `note`, `createdBy` and `userId`.

---

## App endpoints (Bearer token, normal user)

### 1. `GET /api/v1/photo-warning/active`

```json
{ "statusCode": 200, "success": true, "message": "Active photo warning",
  "data": { "hasActiveWarning": true, "warning": { /* app-facing warning */ } } }
```

When there is no pending warning: `{ "hasActiveWarning": false, "warning": null }`.

### 2. `POST /api/v1/photo-warning/:warningId/photos/:photoId/remove`

- `photoId` is `photos[]._id`.
- Removes the asset from the user's gallery (same as `asset/delete`) and sets `status: "removed"`, `removedAt`.
- **Don't** enforce the "women need at least 2 photos" gallery rule here.
- Response: `{ "data": { "warning": { ... } } }`.
- `409` if the photo isn't `flagged`. `404` if the warning or photo isn't found or isn't this user's.

### 3. `POST /api/v1/photo-warning/:warningId/photos/:photoId/replace`

Body: `{ "imageId": "<asset_id>", "url": "<asset url>" }`. `imageId` is the `data.asset_id` returned by the normal `asset/upload` call. The app uploads through the usual pipeline, so the upload's moderation still runs.

- The photo must be `removed`. The asset must belong to this user.
- Add the new photo to the gallery at the slot where the removed one was. Set `status: "replaced"`, `replacement`, `replacedAt`.
- Response: `{ "data": { "warning": { ... } } }`.
- `409` if the photo isn't `removed`. `400` for a bad or foreign asset.

### 4. `POST /api/v1/photo-warning/:warningId/resolve`

- Allowed only when **every** photo is `replaced`. Sets `status: "resolved"` and `resolvedAt`, which lifts the lock.
- Response: `{ "data": { "warning": { ...status: "resolved" } } }`.
- `409` with message `"Replace all flagged photos first"` otherwise.

---

## Locking the app (required)

### Guard middleware

While the user has a `pending` warning, **every protected API** returns:

```json
{
  "message": "Some of your photos break our rules. Replace them to continue.",
  "status": "error", "success": false, "statusCode": 403,
  "code": "PHOTO_WARNING_PENDING",
  "data": { /* app-facing warning */ }
}
```

**Allowlist** (these keep working while a warning is pending):

- `GET /api/v1/photo-warning/active` and `POST /api/v1/photo-warning/*`
- `POST asset/upload`
- `POST dattingApp/users/me` (the app reads the user's gender for the upload)
- `POST dattingApp/users/logout`
- `/api/v1/account-block/*`
- `auth/*` (login)

Run the **block guard first**. A blocked user always gets `ACCOUNT_BLOCKED`, never `PHOTO_WARNING_PENDING`.

### Socket

- When the admin issues a warning and the user is connected, emit **`photo_warning`** with the app-facing warning as the payload, then disconnect them.
- If a user with a pending warning connects, emit `photo_warning` and disconnect them.

### Push (only when the user has no live socket)

`data.type = "PHOTO_WARNING"`. Title: "Action needed on your photos". Body: "Some of your photos break our rules. Replace them to keep using Parpple."

### Visibility

Flagged photos (`status: "flagged"`) are hidden from every other user's view of this profile: feed, discover, likes, matches, chats and profile detail. Other users never see a pending warning.

---

## Admin endpoints (Admin role)

### `POST /api/v1/admin/users/:userId/photo-warnings`

Body:

```json
{ "photos": [ { "imageId": "<asset id>", "reason": "nudity" } ], "note": "optional, internal, max 500" }
```

- `photos` must be non-empty. Each `imageId` must be in the user's current gallery. `reason` must be one of the enum values.
- Never block automatically, whatever the warning count. Blocking is a separate, manual admin action (`POST /api/v1/admin/users/:userId/block`).
- If a warning is already pending, merge the new photos into it. Response: `{ "data": { "action": "updated", "warning": { ... } } }`.
- Otherwise create one. Response: `{ "data": { "action": "created", "warning": { ... } } }`.
- Errors: `400` validation, `403` "Admin accounts cannot be warned", `404` user not found.

### `GET /api/v1/admin/photo-warnings?status=pending&page=1&limit=20&userId=`

`status`: `pending` | `resolved` | `cancelled` | `all` (default `pending`). The response is paginated like the other admin lists (`docs`, `totalDocs`, `page`, …). Populate `userId` with `_id, firstName, lastName, username, email, numericId, gender, gallery, isBlocked`, and `createdBy` with `firstName, lastName, email`.

### `GET /api/v1/admin/users/:userId/photo-warnings`

Response: `{ "data": { "warnings": [ ...newest first ], "activeCount90d": 1, "maxWarnings": 3 } }`.

### `POST /api/v1/admin/photo-warnings/:warningId/cancel`

Body: `{ "note": "optional" }`. Only a `pending` warning can be cancelled. Sets `status: "cancelled"`, which lifts the lock and stops it counting. Un-hide the photos that are still `flagged`. Send a push with `data.type = "PHOTO_WARNING"` so the app re-checks and unlocks. The user's socket is closed while the app is locked, so the push is the only way to reach them. `409` if the warning isn't pending.

---

## Quick reference

| Who | Method | Path |
|---|---|---|
| App | GET | `/api/v1/photo-warning/active` |
| App | POST | `/api/v1/photo-warning/:warningId/photos/:photoId/remove` |
| App | POST | `/api/v1/photo-warning/:warningId/photos/:photoId/replace` |
| App | POST | `/api/v1/photo-warning/:warningId/resolve` |
| App | socket event | `photo_warning` |
| App | 403 code | `PHOTO_WARNING_PENDING` |
| Admin | POST | `/api/v1/admin/users/:userId/photo-warnings` |
| Admin | GET | `/api/v1/admin/photo-warnings` |
| Admin | GET | `/api/v1/admin/users/:userId/photo-warnings` |
| Admin | POST | `/api/v1/admin/photo-warnings/:warningId/cancel` |
