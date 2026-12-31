# Google Sheets setup

The Sheets API has no charge for this level of use. You do not need to enable billing.

1. In https://console.cloud.google.com create a project.
2. APIs & Services → Library → enable **Google Sheets API**.
3. IAM & Admin → Service Accounts → create a service account. No project role is needed.
4. Open it → Keys → Add key → JSON. Save the file **outside the project**. Never commit or share it.
5. Create a Google Spreadsheet. Click Share and add the service account email as **Editor**. Keep general access restricted.
6. Copy the ID from the sheet URL: the part between `/d/` and `/edit`.
7. In `backend/.env`:

       GOOGLE_SHEETS_SPREADSHEET_ID=your_id
       GOOGLE_SERVICE_ACCOUNT_FILE=C:/secure/hostelhub-key.json

8. In `backend`: `npm run sheets:migrate`, then restart.
9. In the Warden dashboard, press **Sync / Retry**.

The first sync copies all existing attendance. The worksheet `Attendance Records` is created automatically.

**View Google Sheet** opens the sheet in the warden's own Google account, so share it (Viewer) with each warden who needs it.

For hosting, set `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_PRIVATE_KEY` (keep the `\n` sequences) instead of the file. If your organisation blocks key creation, ask its Google administrator.
