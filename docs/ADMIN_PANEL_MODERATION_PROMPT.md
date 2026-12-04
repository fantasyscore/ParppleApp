# Admin Panel Prompt: Account Blocking and Photo Warnings

> Paste everything below into the admin panel project (`parppleCmsPanel`: React 17, MUI 5, axios, redux, react-router 6).

---

You are working in the Parpple admin panel (`parppleCmsPanel`). Add two moderation features: **account blocking** and **photo warnings**. Follow the patterns the project already uses for API calls (the existing axios instance and auth header), redux, routing, MUI tables, dialogs and toasts. Don't add new UI libraries.

All APIs use the existing base URL and the admin's `Authorization: Bearer <token>` header. Responses look like this:

```json
// success
{ "message": "...", "statusCode": 200, "success": true, "data": { } }
// error
{ "message": "...", "status": "error", "success": false, "statusCode": 400 }
```

On an error, show `message` in a toast. On a **409**, show the message and refetch the row or list, because another admin already acted.

---

## Part 1: Account blocking (APIs are live)

### 1.1 Users list: blocked filter and badge

`GET /api/v1/admin/users?page=1&limit=20&isBlocked=true`

- `isBlocked`: `true` returns only blocked users, `false` returns only users who aren't blocked, and leaving it out returns everyone. It combines with the existing `search`, `gender` and `hasSubscription` filters.
- Each user now has `isBlocked` and `blockInfo: { reason, blockedAt, blockedBy, lastRevokeRequestAt }`.
- **UI:** add a filter (All / Blocked / Not blocked), or a "Blocked users" tab. Show a red **Blocked** chip on blocked rows.

### 1.2 User detail: Block and Unblock

**Block:** `POST /api/v1/admin/users/:userId/block`, body `{ "reason": "Fake profile" }`

- `reason` is optional, max 500 characters, and **the user sees it**.
- UI: a confirm dialog with a "Reason (shown to the user)" textarea, a 500-character counter and a red "Block user" button.
- On success, update the user from `data.user`.

**Unblock:** `POST /api/v1/admin/users/:userId/unblock`, body `{ "note": "Verified ID on call" }`

- `note` is optional, max 500 characters, and internal only.
- Unblocking also approves the user's pending revoke requests.

Errors for both:

| Status | Message |
|---|---|
| 400 | `Invalid user id`, `Admins cannot block their own account`, `reason must be at most 500 characters` |
| 403 | `Admin accounts cannot be blocked` |
| 404 | `User not found` |
| 409 | `User is already blocked` / `User is not blocked` |

Show **Block** when `isBlocked` is false and **Unblock** when it is true. Hide both for admin accounts.

### 1.3 User detail: Moderation history tab

`GET /api/v1/admin/users/:userId/block-history` returns `data: { user, blockStatus, logs[], revokeRequests[] }`. Both lists are newest first.

- `logs[]`: `{ action: "block" | "unblock", reason, adminId: { firstName, lastName, email }, revokeRequestId, createdAt }`. For `block`, `reason` is the block reason; for `unblock`, it's the admin note. If `revokeRequestId` is set, the unblock came from approving a request.
- `revokeRequests[]`: `{ message, blockReason, status, adminNote, reviewedBy, createdAt, reviewedAt }`.
- **UI:** one timeline, merged and sorted by date:
  - "Blocked by {admin}: {reason}"
  - "Unblocked by {admin}: {note}" (add "via request" when `revokeRequestId` is set)
  - "User requested review: {message}", with a status chip

### 1.4 New page: Unblock requests

`GET /api/v1/admin/block-revoke-requests?status=pending&page=1&limit=20&userId=`

- `status` is one of `pending` (default), `approved`, `rejected`, `superseded`, `all`. `limit` is at most 100.
- Paginated: `docs`, `totalDocs`, `limit`, `page`, `totalPages`, `hasNextPage`, `hasPrevPage`.
- `userId` in each doc is a **populated user object**: `_id, firstName, lastName, username, email, phoneNumber, numericId, gender, gallery, isBlocked, blockInfo`.
- **Table columns:** user (first gallery photo, name, numericId, linked to user detail), block reason, the user's message, requested at, status chip, actions.
- Status tabs: Pending, Approved, Rejected, Superseded, All.
- **Sidebar:** add an "Unblock requests" item with a badge showing the pending count, from `totalDocs` of `?status=pending&limit=1`. Refresh it after every approve or reject.

**Approve / Reject:** `PATCH /api/v1/admin/block-revoke-requests/:requestId`

```json
{ "action": "approve", "adminNote": "Verified" }
{ "action": "reject",  "adminNote": "Photos are not yours" }
```

- `adminNote` is optional, max 500 characters. **On reject, the user sees it.** Label the reject dialog field "Note (shown to the user)".
- Approve unblocks the user. Reject keeps the user blocked; they can send a new request 24 hours after their last one.
- Success `message`: `"Request approved and user unblocked"` or `"Request rejected"`. `data` is the updated row.
- Errors: `400` `action must be 'approve' or 'reject'` or `Invalid request id`; `404` `Revoke request not found`; `409` `Request is already approved / rejected / superseded`.

Status chip colours: pending is amber, approved is green, rejected is red, superseded is grey.

---

## Part 2: Photo warnings (new backend APIs, built alongside this)

An admin flags photos that break the rules and sends a warning. Until the user replaces those photos, the app is locked for them. A warning counts for 90 days. The backend **never blocks automatically**. When a user keeps breaking the rules (for example after 3 warnings), the admin blocks them by hand with the Block button from Part 1.

Reasons (value and label):

| Value | Label |
|---|---|
| `nudity` | Nudity or sexual content |
| `banner_text_ad` | Banner, text or ad |
| `child_safety` | Child safety |
| `violence` | Violence or gore |
| `not_you` | Not your photo |
| `no_face` | Face not visible |
| `other` | Breaks our photo rules |

### 2.1 User detail: Flag photos and send a warning

`POST /api/v1/admin/users/:userId/photo-warnings`

```json
{ "photos": [ { "imageId": "<gallery asset _id>", "reason": "nudity" } ], "note": "optional internal note, max 500" }
```

- **UI:** in the user's gallery section, add a "Flag photos" button. It opens a dialog with the gallery as a grid. The admin selects one or more photos, picks a reason per selected photo (a select under each one) and can add an optional internal note. Then they press "Send warning".
- Above the grid, show "This user has {activeCount90d} of {maxWarnings} warnings in the last 90 days" (from 2.3). If the count is already 3 or more, show a red notice: "This user already has {activeCount90d} warnings. Consider blocking the account instead." Add a "Block user" button next to the notice that opens the Block dialog from 1.2. Sending another warning is still allowed.
- On success (`data.action` is `created` or `updated`): toast "Warning sent", then refresh.
- Errors: `400` validation, `403` "Admin accounts cannot be warned", `404` user not found.

### 2.2 New page: Photo warnings

`GET /api/v1/admin/photo-warnings?status=pending&page=1&limit=20&userId=`

- `status` is one of `pending` (default), `resolved`, `cancelled`, `all`. The response is paginated like the other lists.
- Each doc: `{ _id, userId: {populated user}, warningNumber, maxWarnings, status, photos: [{ _id, imageId, url, reason, reasonLabel, flaggedAt, status: "flagged" | "removed" | "replaced", replacement: { imageId, url } | null }], note, createdBy: { firstName, lastName, email }, createdAt, resolvedAt, expiresAt }`.
- **Table columns:** user, "Warning {warningNumber} of {maxWarnings}", flagged photo thumbnails with reason tooltips, progress ("2/4 replaced"), created by, created at, status chip, actions.
- Clicking a row opens a drawer with each flagged photo next to its replacement (if any).
- Action: **Cancel warning** (only when pending) → `POST /api/v1/admin/photo-warnings/:warningId/cancel` with body `{ "note": "optional" }`. Show a confirm dialog: "The user can use the app again and this warning won't count." `409` means it's no longer pending, so refresh.
- Add a sidebar item "Photo warnings" with a pending-count badge, from `totalDocs` of `?status=pending&limit=1`.

### 2.3 User detail: Warnings tab

`GET /api/v1/admin/users/:userId/photo-warnings` returns `data: { warnings: [...newest first], activeCount90d, maxWarnings }`.

- Show the "{activeCount90d} / {maxWarnings} warnings (90 days)" counter at the top. Turn it red at 3 or more, with a "Block user" shortcut to the Block dialog. Below it, list the warnings with status, date, expiry, flagged photos and replacements.

---

## Done when

- [ ] The users list has the blocked filter and badge.
- [ ] User detail has Block / Unblock with the reason dialog, a Moderation history timeline, a Flag photos dialog and a Warnings tab.
- [ ] The Unblock requests page works: status tabs, approve / reject dialogs and the sidebar badge.
- [ ] The Photo warnings page works: status tabs, detail drawer, cancel and the sidebar badge.
- [ ] Every 4xx shows the API `message`. Every 409 refreshes the affected data.
- [ ] Buttons are disabled while their request is in flight, so a double click can't send two requests.
