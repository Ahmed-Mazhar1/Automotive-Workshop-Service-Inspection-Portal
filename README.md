# Automotive Workshop Service & Inspection Portal

CSE362c / CSE5531, Fall 2026, Team 20

A web portal where customers browse workshop services, check free time slots and book a visit, and technicians manage each booked job through to completion.

## Team

- Ahmed Hossam Mohamed Ezz-El Din Mohamed Mazhar (team leader)
- Ahmed Amr Ahmed Ismail Gabr

## Technology

- Front end: HTML, CSS and JavaScript (ES modules) with explicit state and a render function
- Server: Node.js with Express, JSON REST API, session-based sign-in
- Data: SQLite (better-sqlite3), stored in a file so data survives a restart
- Tests: Node test runner with Supertest

## Prerequisites

- Node.js 20.6 or newer, which includes npm (the seed script uses `--env-file`)
- Tested with Node.js v26.14.0 on Windows 11 (PowerShell)

## Setup

Run these in the project folder, one at a time:

```
npm install
copy .env.example .env
```

Open `.env` and type a password after each `=` (no spaces or quotes). Never commit this file. Then:

```
npm run seed
npm start
```

Open http://localhost:3000.

**Warning:** `npm run seed` deletes all existing data and recreates the sample services and the two demo accounts.

On macOS or Linux, use `cp .env.example .env` instead of `copy`.

## Demo accounts

| Role       | Email                | Password                                             |
| ---------- | -------------------- | ---------------------------------------------------- |
| Customer   | customer@workshop.eg | the value of `SEED_CUSTOMER_PASSWORD` in your `.env` |
| Technician | tech@workshop.eg     | the value of `SEED_TECH_PASSWORD` in your `.env`     |

## The three user journeys

**J1: Browse or discover (customer).** Open the Services page, search by name, and filter by category and tier. Each change sends `GET /api/services?category=&tier=&q=` and the list shows the result, or an empty-state message. Choose a service, then a date, to see free time slots (`GET /api/slots?serviceId=&date=`).

**J2: Create or submit (customer).** Sign in as the customer, choose a service, date and time, then enter the car, the problem and contact details. Oil change bookings also ask for mileage and the last oil change date. `POST /api/bookings` validates every field on the server, saves the booking with status Booked and returns a booking reference. Invalid input is rejected with field-level messages and nothing is saved.

**J3: Review or update (technician).** Sign in as the technician and open the job list. Add inspection notes and cost lines, then move the job Booked, In Progress, Completed. A job can be completed only from In Progress and with at least one cost line. The customer sees the new status, notes and estimate total under My bookings.

## API

| Method | Route                            | Access                                      |
| ------ | -------------------------------- | ------------------------------------------- |
| POST   | /api/auth/register               | Public (creates a customer account only)    |
| POST   | /api/auth/login                  | Public                                      |
| POST   | /api/auth/logout                 | Public                                      |
| GET    | /api/auth/me                     | Signed in                                   |
| GET    | /api/services?category=&tier=&q= | Public                                      |
| GET    | /api/slots?serviceId=&date=      | Public                                      |
| GET    | /api/bookings, /api/bookings/:id | Own bookings (customer) or all (technician) |
| POST   | /api/bookings                    | Customer                                    |
| DELETE | /api/bookings/:id                | Customer, own booking, status Booked        |
| PATCH  | /api/bookings/:id/status         | Technician                                  |
| PATCH  | /api/bookings/:id/notes          | Technician                                  |
| POST   | /api/bookings/:id/estimate-items | Technician                                  |

## Business rules

- Working days are Saturday to Thursday (Friday closed), Cairo time.
- Slots: 09:00, 11:00, 13:00, 15:00, with 2 bookings per service per slot.
- Booking input is validated on the server: supported brand, model, year 1980 to the current year, Egyptian mobile number, email, and a future slot with free capacity.
- Mileage (0 to 1,000,000 km) is required only for oil change bookings.
- Status moves only Booked, then In Progress, then Completed.
- A job needs at least one cost line before it can be completed.

## Project structure

```
server.js           Express app and startup
db/                 schema.sql, database.js, seed.js
middleware/         auth.js (passwords, roles), validators.js (booking rules)
routes/             auth.js, services.js (services and slots), bookings.js
public/             index.html, css/styles.css
public/js/          app.js, api.js, state.js, util.js, services.js, booking.js, jobs.js
tests/              api.test.js, validation.test.js
```

## Tests

```
npm test
```

Twelve tests cover server-side service filtering, booking validation, the oil change rule, sign-in and access control, the technician workflow through to completion, and customer registration (valid and invalid input, duplicate emails, the role being fixed to customer, and passwords stored as hashes). They use a temporary in-memory database and do not touch your real data.

## Defects found and fixed

- **Year changed from 2010 to 2009 before submitting.** The Year field was a number input, and scrolling the mouse wheel over a focused number input changes its value. Fix: the Year, Mileage and cost-amount fields are now plain numeric text fields, and the server still rejects anything that is not a whole number.

## Remaining

- Manual testing of the three journeys on desktop and phone
- Tests for time slots and for persistence after a restart
- Keyboard, accessibility and browser-compatibility checks, with notes
- Security evidence write-up and an insufficient-evidence diagnosis case
- Screenshots and request/response evidence, report, slides and demo script

## Known limitations

- Sessions are stored in memory, so users sign in again after a server restart. Bookings are kept.
- All technicians share one job queue: any technician can update any job, and the job does not record who worked on it.
- Sign-in has no rate limiting.
- The server does not set security headers such as Content-Security-Policy.
- The interface is English only. Arabic text is accepted and stored correctly.
- Customers can create their own account; technician accounts are created only through the seed script, never by sign-up. Password recovery, online payments, notifications and parts inventory are out of scope.
- Registration has no rate limiting or email verification.
