# Data model (Cloud Firestore)

All user data lives under `/users/{uid}`. Access and validation are enforced by
`firestore.rules` and tested in `tests/rules/firestore.rules.test.ts`
(`npm run test:emulator`, against the Firestore emulator).

Conventions:
- Document ids are auto ids, except recurrence occurrences (`{seriesId}_{YYYY-MM-DD}`).
- Field names are camelCase.
- Task dates are `'YYYY-MM-DD'` strings and times are `'HH:MM'`, interpreted in the
  profile timezone (ADR-005).
- `createdAt`/`updatedAt` are written with `serverTimestamp()` (the rules require it).
- Soft archive uses `archivedAt`. Hard delete is also allowed, and the audit log keeps
  history.

```
/users/{uid}                     profile + preferences
  /tasks/{taskId}
  /taskEvents/{eventId}          audit log — append-only, written with each task change
  /projects/{projectId}
  /goals/{goalId}
  /goalCheckins/{checkinId}
  /milestones/{milestoneId}
  /habits/{habitId}
  /habitLogs/{logId}
  -- later --
  /conversations, /memories, /assistantActions      (Phase 2)
  /fcmTokens, /notificationLogs, /jobRuns           (Phase 4)
  /calendars, /calendarEvents, /companionDevices    (Phase 5)
```

## `/users/{uid}`
| Field | Type | Notes |
|---|---|---|
| displayName | string? | ≤100 |
| timezone | string | IANA, default `America/Vancouver` |
| locale | string | default `en-CA` |
| preferences | map | assistantName (`Atlas`), assistantPersonality (`executive`), theme (`system`/`light`/`dark`), voiceEnabled, memoryEnabled, pushEnabled, morningBriefing {enabled, time `07:30`}, eveningReview {enabled, time `20:30`}, deadlineReminders, overdueAlerts, recommendationAlerts, quietHours {start `22:00`, end `07:00`} |
| createdAt, updatedAt | timestamp | server |

## `tasks`
| Field | Type | Rules |
|---|---|---|
| title | string | required, 1–500 |
| description | string? | ≤10000 |
| status | enum | `inbox` `not_started` `in_progress` `completed` `cancelled` |
| priority | enum | `critical` `high` `medium` `low` |
| dueDate / dueTime | date / time? | time requires date |
| scheduledDate / scheduledTime | date / time? | time requires date |
| estimatedMinutes | int? | 1–10080 |
| projectId / goalId / milestoneId | id? | must exist in the same user's subtree |
| dependsOn | id[]? | ≤20; cycle check in service |
| recurrenceRule | string? | RRULE; requires recurrenceSeriesId |
| recurrenceSeriesId / recurrenceOccurrence | id / date? | |
| postponeCount | int | 0 on create; +1 exactly when dueDate or scheduledDate moves later |
| lastPostponedAt | timestamp? | |
| sortOrder | number? | |
| source | enum | `manual` `quick_capture` `assistant` `voice` `recurrence` `import` |
| completedAt | timestamp? | present ⇔ status = completed |
| archivedAt | timestamp? | |
| createdAt / updatedAt | timestamp | server; createdAt immutable |

## `taskEvents` (audit)
`taskId`, `type` (`created` `updated` `completed` `reopened` `rescheduled` `archived`
`unarchived` `deleted`), `actor` (`user` `assistant` `system`, from the task's
`source`/server context), `changes` ({field: {old, new}} or a full snapshot),
`createdAt`. Written in the same batch as every task change. The rules verify that it
matches a real write in that batch, and entries can never be edited or deleted. Powers undo, history and postponement analysis.

## `projects`
name (1–200), description, status (`planning` `active` `on_hold` `completed`
`cancelled`), priority, goalId?, startDate?, targetDate? (≥ startDate), completedAt?,
archivedAt?, timestamps.

## `goals`
name, description, category, horizon (`short` `medium` `long`), status (`active`
`paused` `achieved` `abandoned`), targetDate, metricUnit/metricStart/metricTarget/
metricCurrent (optional numeric tracking), achievedAt, archivedAt, timestamps.

## `goalCheckins`
goalId (must exist), value?, note?, recordedAt, createdAt. Append-only (no update).

## `milestones`
Exactly one of projectId or goalId; title, targetDate?, completedAt?, sortOrder.

## `habits` / `habitLogs`
Habit: name, description, goalId?, period (`day` `week` `month`), targetPerPeriod
(1–100), preferredWeekdays? (ISO 1–7), active, archivedAt.
Log: habitId (must exist), completedOn (local date), completedAt, notes.

## Indexes
`firestore.indexes.json`: tasks by (status, dueDate), (status, scheduledDate),
(projectId, sortOrder); habitLogs by (habitId, completedOn desc). Single-field indexes
are automatic.

## Backups and data rights
- Backups: managed backups need the paid plan, so use the JSON export in Settings
  (manual, with an optional periodic reminder).
- Export: Settings → download JSON of `/users/{uid}/**`.
- Delete: in the browser after a recent sign-in, delete every subcollection, then
  `/users/{uid}`, then the Auth user.
