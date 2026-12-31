# HostelHub – Smart Hostel Management System

**Project type:** Final Year Project
**Architecture:** Three-Tier Monolithic Web Application Architecture
**Objective:** Manage hostel attendance, requests, gate movements and accounts in one web application.

## Modules
- **Student:** GPS night attendance, history, outpass and leave requests, QR pass, gate history.
- **Warden:** student management, attendance, approvals, gate monitoring, password reset.
- **Security:** QR scanning, IN/OUT records, student records, movement history.
- **Admin:** student, warden and security accounts, reports with CSV export.

## Stack
React, Vite, JavaScript, HTML, CSS, React Router, Axios, Node.js, Express.js, PostgreSQL, JWT, bcrypt, node-cron, Capacitor (Android), html5-qrcode, qrcode.react.

## Technical highlights
- Role-based authorization enforced by Express middleware.
- Server-side geofence, accuracy and timestamp checks.
- QR gate entries recorded in database transactions.
- Scheduled 10 PM IST marking of absentees.
- Demo sessions isolated in a separate PostgreSQL schema.
- Attendance copied to Google Sheets through the Sheets API, with retry (needs configuration).
