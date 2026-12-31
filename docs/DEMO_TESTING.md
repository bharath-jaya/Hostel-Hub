# Demo accounts (local testing)

## Set up (once)
1. Add to `backend/.env` (do not use `#` in the value):
   `DEMO_ENABLED=true`
   `DEMO_PASSWORD=HostelDemo@2026`
2. In `backend`, run `npm run demo:seed`. Run it again any time to reset the demo data.
3. Restart the backend.

| Demo | Email | Password |
|---|---|---|
| Student | student@demo.hostelhub.test | value of DEMO_PASSWORD |
| Warden | warden@demo.hostelhub.test | value of DEMO_PASSWORD |

## Isolation and limits
- The demo cannot open or sync the real Google Sheet. After `sheets:migrate`, run `demo:seed` again.
- Demo data lives in the PostgreSQL schema `hostelhub_demo`. Real rows in `public` are not read or changed by demo sessions.
- Allowed: view screens; student attendance, outpass and leave requests; warden approve or reject.
- Blocked by the backend: everything else, including password changes, adding, editing or vacating students, and Admin or Security APIs.
- Attendance keeps the real rules: 8 PM to 10 PM and inside the hostel radius.
- The database user needs permission to create a schema. Seed again after any table change.
- The demo password is public on purpose. Never reuse it for a real account.
