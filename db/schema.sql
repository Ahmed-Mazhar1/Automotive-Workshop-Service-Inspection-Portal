PRAGMA foreign_keys = ON;

DROP TABLE IF EXISTS estimate_items;
DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS services;
DROP TABLE IF EXISTS users;


CREATE TABLE users (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name  TEXT NOT NULL CHECK (length(full_name) BETWEEN 1 AND 100),
    email      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password   TEXT NOT NULL,
    role       TEXT NOT NULL CHECK (role IN ('customer', 'technician'))
);


-- services: catalogue with categories and pricing tiers (EGP)

CREATE TABLE services (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE,
    category    TEXT NOT NULL,                       -- e.g. Maintenance, Diagnostics, Brakes
    tier        TEXT NOT NULL,                       -- e.g. Basic, Standard, Premium
    price_egp   REAL NOT NULL CHECK (price_egp >= 0),
    description TEXT NOT NULL DEFAULT ''
);

CREATE INDEX idx_services_category_tier ON services (category, tier);


-- bookings
-- Slot availability is derived: capacity (config) minus COUNT of
-- bookings with the same service_id + slot_date + slot_time.

CREATE TABLE bookings (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    reference_code       TEXT NOT NULL UNIQUE,                     
    customer_id          INTEGER NOT NULL REFERENCES users (id),
    service_id           INTEGER NOT NULL REFERENCES services (id),
    slot_date            TEXT NOT NULL CHECK (slot_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),  -- YYYY-MM-DD (Cairo)
    slot_time            TEXT NOT NULL CHECK (slot_time GLOB '[0-9][0-9]:[0-9][0-9]'),                       -- HH:MM (Cairo)
    car_brand            TEXT NOT NULL,
    car_model            TEXT NOT NULL CHECK (length(car_model) BETWEEN 1 AND 50),
    car_year             INTEGER NOT NULL CHECK (car_year >= 1980),   -- upper bound (current year) checked in server
    issue_description    TEXT NOT NULL CHECK (length(issue_description) BETWEEN 1 AND 1000),  -- Arabic/English (UTF-8)
    contact_mobile       TEXT NOT NULL CHECK (contact_mobile GLOB '01[0125][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'
                         AND length(contact_mobile) = 11),
    contact_email        TEXT NOT NULL,
    mileage_km           INTEGER CHECK (mileage_km IS NULL OR mileage_km BETWEEN 0 AND 1000000),  -- oil change only
    last_oil_change_date TEXT CHECK (last_oil_change_date IS NULL
                  OR last_oil_change_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    status               TEXT NOT NULL DEFAULT 'Booked' CHECK (status IN ('Booked', 'In Progress', 'Completed')),
    inspection_notes     TEXT NOT NULL DEFAULT '',
    created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))  -- UTC
);

CREATE INDEX idx_bookings_slot     ON bookings (service_id, slot_date, slot_time);
CREATE INDEX idx_bookings_customer ON bookings (customer_id);
CREATE INDEX idx_bookings_status   ON bookings (status);



CREATE TABLE estimate_items (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id  INTEGER NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
    description TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 200),
    amount_egp  REAL NOT NULL CHECK (amount_egp > 0)
);

CREATE INDEX idx_estimate_items_booking ON estimate_items (booking_id);