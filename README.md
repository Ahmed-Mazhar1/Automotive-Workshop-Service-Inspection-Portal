# Automotive Workshop Service & Inspection Portal

CSE362c / CSE5531, Fall 2026, Team 20

A web portal where customers browse services and book appointments, and technicians manage each job to completion.

## Team
- Ahmed Hossam Mohamed Ezz-El Din Mohamed Mazhar (team leader)
- Ahmed Amr Ahmed Ismail Gabr

## Technology
HTML, CSS and JavaScript (ES modules), Node.js with Express, SQLite (better-sqlite3), Node test runner with Supertest.

## Setup
Requires a recent Node.js version with npm.

```
npm install
copy .env.example .env
# edit .env and set both passwords
npm run seed
npm start
```

Then open http://localhost:3000.

**Warning:** `npm run seed` deletes all existing data.

## Demo accounts
Customer: customer@workshop.eg. Technician: tech@workshop.eg.
Passwords are the ones you set in `.env.example` before seeding.

## Work done so far
- J1: service list with search, category and tier filters, and free time slots
- J2: booking form with server-side validation and a booking reference
- J3: technician status updates, inspection notes and cost estimates
- Customer cancellation of bookings that have not started
- Sign-in with hashed passwords and role-based access
- Responsive front-end layout

## API
| Method | Route | Access |
|---|---|---|
| POST | /api/auth/login | Public |
| POST | /api/auth/logout | Public |
| GET | /api/auth/me | Signed in |
| GET | /api/services?category=&tier=&q= | Public |
| GET | /api/slots?serviceId=&date= | Public |
| GET | /api/bookings, /api/bookings/:id | Own bookings (customer) or all (technician) |
| POST | /api/bookings | Customer |
| DELETE | /api/bookings/:id | Customer, own booking, status Booked |
| PATCH | /api/bookings/:id/status | Technician |
| PATCH | /api/bookings/:id/notes | Technician |
| POST | /api/bookings/:id/estimate-items | Technician |

## Business rules
- Working days are Saturday to Thursday, Cairo time.
- Slots: 09:00, 11:00, 13:00, 15:00, with 2 bookings per service per slot.
- Status moves only from Booked to In Progress to Completed.
- A job needs at least one cost line before it can be completed.

## Tests
```
npm test
```
API tests cover filtering, validation, oil change rules, sign-in, access and job completion.

## Remaining
- Manual testing of the three journeys on desktop and phone
- Tests for slots and persistence after restart
- Keyboard, accessibility and browser-compatibility checks
- Screenshots and request/response evidence

## Known limitation
Sessions are stored in memory, so users must sign in again after a server restart. Bookings are kept.
