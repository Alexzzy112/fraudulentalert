# Real-Time Fraudulent Transaction Alert System for Online Banking

Sentinel is an undergraduate Computer Science project demonstrating simulated online banking transfers, configurable rule-based fraud scoring, real-time alerts, and an investigation workflow. It does not connect to a bank, move real money, or prevent/reverse actual transfers.

## Stack

- Vanilla JavaScript, HTML and responsive CSS (Chart.js for analytics)
- Node.js and Express REST API
- MongoDB Atlas and Mongoose
- Socket.IO for real-time events
- JWT sessions, bcrypt password hashing, Helmet, rate limits, and Mongo query sanitization

## Requirements

- Node.js 20 or later and npm
- MongoDB Atlas database or a local MongoDB replica set. Transfers use MongoDB transactions, which require a replica set (Atlas supports this).

## Setup

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI` to your database connection string, including the intended database name after the host (for example, `...mongodb.net/fraud_alert_system?retryWrites=true&w=majority`). If the URI has no database path, the app uses `MONGODB_DB_NAME` or defaults to `test`. Use a database user with only the permissions this project needs and allow your development IP in Atlas.
4. Set `JWT_SECRET` to a private random value with at least 32 characters.
5. Set unique staff emails and strong passwords (at least 12 characters) for `SEED_ADMIN_*` and `SEED_INVESTIGATOR_*`. The seed script refuses placeholder passwords. Do not commit `.env`.
6. Create staff accounts and default detection rules: `npm run seed`
7. Start the server: `npm run dev` (or `npm start`)
8. Open `http://localhost:3000`. Customer accounts can be registered from the landing page. New customers receive a $10,000 simulated starting balance.

The application will not start without `MONGODB_URI`. No fake database mode is presented as connected. MongoDB Atlas is the intended persistence layer.

To ensure the administrator configured by `SEED_ADMIN_EMAIL` exists in a database and set its password to `SEED_ADMIN_PASSWORD`, run `npm run reset:admin -- <database-name>` (for example, `npm run reset:admin -- test`). It creates the admin if missing or updates that admin's password; it refuses to change an account with a different role and never prints the password.

### Repair an obsolete MongoDB index

If registration reports a duplicate-key error for the obsolete `username_1` or `referralCode_1` user index, run `npm run repair:indexes -- <database-name>` (for this deployment, `npm run repair:indexes -- test`). This removes only those exact legacy unique indexes and preserves all user documents. It uses the URI credentials in local `.env`, prints the selected database, and refuses an unexpected index definition.

### Reset demonstration data and preserve staff

To erase all application data in a named database while retaining existing administrator and investigator user records, run `npm run reset:data -- test` (replace `test` with the exact target database name). The script explicitly selects that database even if the URI path names another one, refuses to proceed if it finds no staff users, removes the obsolete `username_1` index, and restores the default fraud rules. Customer users, simulated accounts, transactions, alerts, investigations, notifications, and audit logs are deleted. This is destructive and cannot be undone. In PowerShell, if script execution policy blocks `npm`, use `npm.cmd run reset:data -- test`.

## Roles and access

- **Customer:** self-register, view a simulated balance and history, make transfers, receive security alerts, update profile, and change password.
- **Administrator:** access system analytics, transaction and alert monitoring, customer account status, configurable rule toggles, and audit logs.
- **Fraud investigator:** access transaction and alert monitoring, inspect a flagged transaction, add notes, and update its investigation outcome.

Create administrators and investigators with the seed script. Public registration always assigns the customer role; API input cannot choose a privileged role.

## Transfer and risk behavior

Every accepted transfer is evaluated against enabled MongoDB fraud rules. The starter rules check a high amount, rapid transfers, unfamiliar device, unfamiliar location, abnormal behavior, daily volume, and repeated insufficient-balance attempts. Default points and thresholds are stored in the `FraudRules` collection and can be changed by an administrator through the API/UI. Scores are capped at 100: 0–29 low, 30–59 medium, 60–79 high, and 80–100 critical.

Scores of 30 or higher produce a flagged transaction and fraud alert. Flagged transfers are recorded but do not change balances. Low-risk transfers debit and credit both simulated accounts inside a MongoDB transaction, preventing partial balance updates. Every transfer requires an `Idempotency-Key`; repeated requests with the same key and payload return the original result without applying a second transfer. Insufficient-balance attempts are recorded as rejected transactions and can trigger the repeated-failure rule. These are prototype rules, not banking standards.

Device and location are demonstration inputs from the transfer form; they are not trusted identity or geolocation signals. The unusual-device/location rules need prior account activity to compare against.

## API overview

All responses use `{ success, message?, data? }` JSON. Protected routes use `Authorization: Bearer <token>`.

| Area | Routes |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/change-password` |
| Customer | `GET/PATCH /api/profile`, `GET /api/dashboard`, `GET /api/customers/resolve/:accountNumber` |
| Transactions | `POST/GET /api/transactions` |
| Alerts | `GET /api/alerts`, `PATCH /api/alerts/:id/status`, `POST /api/alerts/:id/notes` |
| Investigations | `GET /api/investigations/:alertId` |
| Administration | `GET /api/admin/stats`, `GET /api/admin/customers`, `PATCH /api/admin/customers/:id/status`, `GET/PATCH /api/admin/rules`, `GET /api/admin/audit` |
| Notifications | `GET /api/notifications`, `PATCH /api/notifications/read` |
| Health | `GET /api/health` |

Socket.IO events include `transaction:update` and `fraud:alert`. Authenticated clients join their own user room; staff join role rooms.

## Test and evaluation

Run the pure fraud scoring unit tests with `npm test`. They check prototype risk band boundaries, score addition, and the cap at 100. The tests do not connect to MongoDB or exercise the browser, transaction atomicity, authentication endpoints, or Socket.IO.

### Manual functional test plan

Use two separately registered customer accounts and their account numbers. Sign in as staff using the credentials configured in `.env`.

1. Register a customer with an invalid email or short password; expect validation errors. Register valid customers; expect simulated accounts and starting balances.
2. Sign in with valid credentials, then an invalid password; expect a session for the first and HTTP 401 for the second.
3. Transfer a low amount to the second customer; verify sender debit, recipient credit, successful status, and both histories.
4. Transfer an amount at or above the configured high-value threshold; verify a risk score and flagged alert, with balances unchanged.
5. Perform enough transfers inside the configured rapid window; verify the rapid-activity rule contributes points.
6. Change the device or location after account history exists; verify the corresponding configured rule is evaluated.
7. Keep an administrator or investigator session open while submitting a flagged transfer; verify the alert toast arrives without refreshing.
8. As a customer, attempt an admin endpoint; expect HTTP 403. As an investigator, attempt customer account management; expect HTTP 403.
9. Add investigation notes and set outcomes; reload and verify persistence and current alert status.
10. Restart the server and verify MongoDB-backed user, transaction, and alert records remain available.

No accuracy, precision, recall, F1, TP, TN, FP, or FN claims are included because no labelled fraud evaluation dataset has been supplied or run. The rule unit tests are not a labelled detection evaluation.

## Data collections

Mongoose schemas define Users, Accounts, Transactions, FraudAlerts, Investigations, Notifications, FraudRules, and AuditLogs with references, timestamps, validation, and query indexes. Password hashes are excluded from standard user queries and never returned by API serializers.

## Development notes

- `npm run dev` uses Node's built-in watch mode.
- Configure `CLIENT_ORIGIN` to the exact origin serving the app when not using the default local URL.
- The Chart.js and Google Fonts assets are loaded from external CDNs. The main application/API is served locally; offline use needs local copies of these assets.
- Set `NODE_ENV=production`, configure HTTPS at the reverse proxy, rotate secrets, and review rate limits before any deployment beyond a local academic demonstration.
