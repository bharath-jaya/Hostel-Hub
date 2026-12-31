# HostelHub – Smart Hostel Management System

Final Year Project, Adithya Institute of Technology. Attendance, outpass and leave approvals, QR gate records and reports for Students, Wardens, Security and Admins.
Three-tier monolith: React + Vite, Node.js + Express, PostgreSQL. Google Sheets is an optional secondary report.

## Run locally
Use Node.js 24 LTS or newer (Capacitor CLI requires 24+). Keep your existing `.env` files; compare them with `.env.example`.

Backend (port 3000):

    cd backend
    npm install
    npm run sheets:migrate   # once: adds the attendance_sync table
    npm run demo:seed        # optional: see docs/DEMO_TESTING.md
    npm test
    npm start

Frontend, in a second terminal:

    cd frontend
    npm install
    npm run dev

`VITE_API_URL` should be `http://localhost:3000/api`. Set `VITE_GITHUB_URL` to show the GitHub links.

## Documents
See `docs/` for demo accounts, GPS security, Google Sheets setup, sync behaviour and the resume description.
