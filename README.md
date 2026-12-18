<div align="center">

# 🔧 AutoCare Workshop

### Automotive Workshop Service & Inspection Portal

*Book a visit in minutes. Follow the job from the bay to the final bill.*

![Node](https://img.shields.io/badge/Node.js-20.6%2B-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-003B57?logo=sqlite&logoColor=white)
![Tests](https://img.shields.io/badge/tests-34%20passing-2EA44F)
![Course](https://img.shields.io/badge/CSE362c%20%2F%20CSE5531-Team%2020-1F4E79)

</div>

---

## ✨ What it does

| 🚗 Customers | 🛠️ Technicians |
|---|---|
| Browse services with prices in EGP | See every booked job in one list |
| Search and filter by category and tier | Record inspection notes (Arabic or English) |
| See free time slots for any working day | Add cost lines and a running estimate |
| Book with full car details, with server-side checks | Move jobs **Booked → In Progress → Completed** |
| Follow the status, notes and estimate | Review finished work under **Completed** |
| Create their own account, cancel a booking before work starts | Active / Completed / All views |

## 🧭 How it fits together

```mermaid
flowchart LR
    B["🌐 Browser<br/>HTML · CSS · JS modules"] -- "HTTP / JSON" --> S["⚙️ Express API<br/>sessions · validation · roles"]
    S -- "SQL" --> D[("🗄️ SQLite file<br/>persists across restarts")]
```

## 🚀 Quick start

**You need:** Node.js 20.6 or newer (includes npm). Tested with Node.js v26.14.0 on Windows 11 (PowerShell).

```bash
npm install
copy .env.example .env      # macOS/Linux: cp .env.example .env
```

Open `.env` and type a password after each `=` (no spaces, no quotes). **Never commit this file.**

```bash
npm run seed                # creates the sample data and demo accounts
npm start                   # then open http://localhost:3000
```

> ⚠️ `npm run seed` **deletes all existing data** and starts fresh.

### 👤 Demo accounts

| Role | Email | Password |
|---|---|---|
| Customer | `customer@workshop.eg` | `SEED_CUSTOMER_PASSWORD` from your `.env` |
| Technician | `tech@workshop.eg` | `SEED_TECH_PASSWORD` from your `.env` |

New customers can also use **Sign in → Create an account**. Technician accounts exist only through the seed script.

### 📱 Try it on a phone
Connect the phone to the same Wi-Fi as your PC, run `ipconfig`, and open `http://<your IPv4 address>:3000`. Allow Node.js through the firewall on private networks only.

### 🩺 Troubleshooting

| Problem | What to do |
|---|---|
| `npm` or `node` is not recognized (Windows) | Add the Node.js folder to your PATH, then open a new terminal. In PowerShell, use `npm.cmd` if scripts are blocked |
| `no such table: users` | Run `npm run seed` once so the tables and sample data are created |
| `npm run seed` stops and asks for passwords | Copy `.env.example` to `.env` and fill in both passwords first |
| A database viewer shows older data than the app | SQLite runs in WAL mode, so a viewer that reads only `workshop.db` can lag behind. Stop the server and refresh, or query with `better-sqlite3` |
| Phone cannot open the page | Same Wi-Fi as the PC, use the PC's IPv4 address, and allow Node.js through the firewall on private networks |

## 🗺️ The three journeys

<details open>
<summary><b>J1 · Browse or discover</b> (customer)</summary>

Open **Services**, search by name and filter by category and tier. Every change sends `GET /api/services?category=&tier=&q=`. Choose a service and a date to see free slots from `GET /api/slots?serviceId=&date=`. An empty-state message appears when nothing matches.
</details>

<details>
<summary><b>J2 · Create or submit</b> (customer)</summary>

Pick a service, date and time, then enter the car, the problem and your contact details. Oil changes also ask for mileage and the last oil change date. `POST /api/bookings` validates every field on the server, saves the booking as **Booked** and returns a reference such as `BK-1A2B3C4D`. Invalid input is rejected with messages next to the fields, and nothing is saved.
</details>

<details>
<summary><b>J3 · Review or update</b> (technician)</summary>

Open the **Job list**, add inspection notes and cost lines, then move the job forward. A job can only be completed from *In Progress* and only with at least one cost line. The customer sees the new status, notes and estimate total under **My bookings**.
</details>

## 📐 Business rules

- 📅 Open **Saturday to Thursday** (Friday closed), Cairo time
- 🕘 Slots at **09:00, 11:00, 13:00, 15:00**, with **2 bookings** per service per slot
- ✅ Server checks: supported brand, model, year (1980 to now), Egyptian mobile number, email, future slot with free capacity
- 🛢️ Mileage (0 to 1,000,000 km) is required **only** for oil changes
- ➡️ Status only moves forward, one step at a time
- 🧾 Completing a job needs at least one cost line

## 🔌 API

| Method | Route | Who |
|---|---|---|
| POST | `/api/auth/register` | Public (creates a customer only) |
| POST | `/api/auth/login` · `/logout` | Public |
| GET | `/api/auth/me` | Signed in |
| GET | `/api/services?category=&tier=&q=` | Public |
| GET | `/api/slots?serviceId=&date=` | Public |
| GET | `/api/bookings` · `/api/bookings/:id` | Own bookings (customer) · all (technician) |
| POST | `/api/bookings` | Customer |
| DELETE | `/api/bookings/:id` | Customer, own booking, status Booked |
| PATCH | `/api/bookings/:id/status` · `/notes` | Technician |
| POST | `/api/bookings/:id/estimate-items` | Technician |

Status codes used: `200` `201` `204` `400` `401` `403` `404` `409` `413` `422` `429`.

## 🛡️ Security at a glance

- 🔑 Passwords stored as **salted scrypt hashes**, compared in constant time
- 🚪 Role checks on **every** protected route (401 without a session, 403 for the wrong role); customers get 404 for other people's bookings
- 💉 **Parameterised SQL** everywhere, plus CHECK constraints in the schema
- 🧼 User text is **escaped** before it is drawn on the page
- 🍪 Session cookie is `HttpOnly` and `SameSite=Strict`; the session is regenerated at sign-in
- 🧱 Security headers (Content-Security-Policy, `X-Frame-Options`, `nosniff`); Express is not advertised
- 🐌 **Rate limiting**: 10 failed sign-ins per 15 minutes and 20 sign-ups per hour, per client
- 🙈 Secrets live in an untracked `.env` file; generic error messages; 20 KB request limit

## 🧪 Tests

```bash
npm test        # 34 tests, about 4 seconds
```

Tests use a temporary database, so your real data is never touched.

| File | Tests | What it proves |
|---|---|---|
| `validation.test.js` | 5 | Service filtering, booking rules, the oil change rule, sign-in refusal |
| `slots.test.js` | 6 | Capacity, full slots, Friday, past dates, cancelling frees a slot |
| `access.test.js` | 10 | 401/403/404 rules, status order, cost lines, notes, hostile text, cancelling |
| `register.test.js` | 6 | Sign-up rules, duplicate emails, role fixed to customer, password hashing |
| `security.test.js` | 5 | Security headers, cookie flags, generic errors, rate limiting |
| `persistence.test.js` | 1 | Real server **restart**: bookings, status, notes and costs survive |
| `api.test.js` | 1 | Whole booking-to-completion workflow |

## 📁 Project structure

```
server.js              Express app, headers, rate limits, routes
db/                    schema.sql · database.js · seed.js
middleware/            auth · validators · security · rateLimit
routes/                auth · services (and slots) · bookings
public/                index.html · css/styles.css
public/js/             app · api · state · util · services · booking · jobs
tests/                 *.test.js and helpers.js
```

## 🐞 Defects found and fixed

| Symptom | Cause | Fix |
|---|---|---|
| The year changed from **2010 to 2009** before saving | Scrolling over a focused number input changes its value | Year, mileage and cost fields are now numeric text inputs; the server still checks them |

## ⚠️ Known limitations

- Sessions are kept in memory, so everyone signs in again after a server restart (bookings are kept)
- All technicians share one job queue; a job does not record who worked on it
- No email verification or password recovery; the interface is English only (Arabic text is accepted and stored correctly)
- Slot times and capacity are fixed in code; no payments, notifications or inventory

## 👥 Team

Team 20, CSE362c / CSE5531, Fall 2026, MSA University

- Ahmed Hossam Mohamed Ezz-El Din Mohamed Mazhar (team leader)
- Ahmed Amr Ahmed Ismail Gabr

---

<div align="center"><sub>Built with Node.js, Express and SQLite</sub></div>
