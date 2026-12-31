# Attendance synchronization

PostgreSQL is the source of truth. The sheet is a copy.

## Flow
Attendance is saved first. A sync then runs after a student marks, after the 10 PM ABSENT job, every 5 minutes, and on **Sync / Retry**. A Google failure never undoes attendance.

State is kept in `attendance_sync`: a record with no row or `PENDING` is pending; otherwise `SYNCED` or `FAILED` with the last error.

Attendance ID identifies a row: an existing ID is updated, a new one appended, so retries do not duplicate. This assumes one backend instance.

## Limits
- Records are sent 500 at a time.
- A synced record edited later directly in the database is not sent again.
- GPS accuracy is stored only for attendance marked after this update.
- Do not sort or edit column A while a sync is running.
- Demo data is never synced.

## Troubleshooting
| Error | Fix |
|---|---|
| Google API 403 | Share the sheet with the service account as Editor, and enable the API. |
| Google API 404 | Check the spreadsheet ID. |
| invalid_grant | Check the key file and the computer's clock. |
| Database setup needed | Run `npm run sheets:migrate`. |
