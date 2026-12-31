-- Adds one new table. No existing table or row is changed.
CREATE TABLE IF NOT EXISTS attendance_sync (
    attendance_id INTEGER PRIMARY KEY,
    status VARCHAR(10) NOT NULL DEFAULT 'PENDING',
    attempts INTEGER NOT NULL DEFAULT 0,
    accuracy REAL,
    last_error TEXT,
    synced_at TIMESTAMPTZ
);
