# TrabahoTa! — From Tambay to Trabaho

Academic project • ITCC 14 • Xavier University – Ateneo de Cagayan • BS Information Technology

TrabahoTa! connects Xavier University student applicants with participating companies and organizations. It supports UN Sustainable Development Goal 8 (Decent Work and Economic Growth) by facilitating access to employment, internship and OJT opportunities.

## Deployment

- Frontend: https://trabahota.netlify.app
- Flask API: https://trabahota-api.onrender.com/api
- Same-origin API proxy: https://trabahota.netlify.app/api
- Repository: https://github.com/VAPERNICOLAI/TrabahoTa-
- Application deployment baseline: `749aca7` (December 15, 2026; GUI revision pending deployment)

## Roles and features

| Role | Capabilities |
|---|---|
| Student | Register using XU email domain, maintain qualifications and PDF résumé, upload profile image, browse opportunities, apply after manual verification, track decisions, withdraw eligible applications, receive notifications. |
| Company | Register, obtain manual administrator approval, publish and manage owned opportunities, view authorized applicant profiles and résumés, review applications, manage logo, archive company profile, receive notifications. |
| Administrator | Review student verification and company approval; monitor users, opportunities and applications; read-only login history and activity audit logs. |

## Architecture

Browser (HTML, CSS, JavaScript) → Netlify `/api` proxy → Flask/Gunicorn on Render → PostgreSQL. Local development uses SQLite. The project exposes 55 REST operations across 44 resource paths and 12 relational tables. PDF résumés and processed images are stored in database binary columns. Authentication uses Flask session cookies rather than JWT, with role and resource-ownership checks and an Origin check on mutating API requests.

## Local development

From the repository root (macOS/Linux):

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
unset DATABASE_URL PROD_DATABASE_URL FLASK_ENV
export SQLITE_DATABASE_PATH="$PWD/backend/trabahota_dev.db"
python backend/app.py
```

In a second terminal:

```bash
source .venv/bin/activate
python -m http.server 5500 --directory frontend --bind 127.0.0.1
```

Open http://127.0.0.1:5500. Backend health check: http://127.0.0.1:5000/api/health. Keep secrets in environment variables, not committed source. The dependency manifest is `backend/requirements.txt`.

## Application rules

- Verified students may apply to eligible open opportunities belonging to approved active companies. An optional deadline is inclusive in the Asia/Manila time zone.
- Duplicate applications are rejected, even following withdrawal. A late application returns HTTP 422.
- Application transitions: submitted (or legacy pending) → under_review → interview, accepted or rejected; interview → accepted or rejected.
- Students may withdraw submitted, pending or under_review applications. Accepted, rejected and withdrawn are terminal. A withdrawal preserves the row and records a timestamp for new withdrawals.
- Opportunity and company archiving retain historical applications. Company archiving also disables login and closes/archives its listings.
- Notifications are generated on application submission, status update, withdrawal, manual student verification and company approval changes/actions. The UI polls unread counts every 30 seconds; the list displays up to 50 latest entries.

## Documentation

- `docs/openapi.yaml`: OpenAPI 3.0.3 description of the 55 implemented operations (source-reconciled request/response documentation; image input details delegated to image_utils.py).
- `docs/ERD.md`: ten-table entity relationship diagram and constraints (reconciled against backend/database.py).

## Verification evidence

- 39/39 isolated SQLite professor-feedback functional checks passed.
- 37/37 isolated SQLite notification functional checks passed.
- Production PostgreSQL verification workflow 49327865271 completed successfully and found all nine expected tables and the three new audit columns.
- Production direct and proxied health checks returned database connected. Both notification GET endpoints returned HTTP 401 without login. Deployed notification JavaScript matched the local file and both dashboard pages include it.
- Encrypted production backup run 49316497153 completed and the artifact was downloaded.

## Activity audit release

The system records 27 authentication, authorization and business audit event types. Administrators can retrieve and filter records using `GET /api/admin/audit-logs`. Audit coverage includes OTP issuance, verification, failed attempts, delivery failures, email verification and password recovery. Encrypted PostgreSQL backups and isolated restoration were successfully tested on the previous production schema.

## Limitations and future work

Email ownership verification is implemented through one-time verification codes. Administrative student verification and company approval remain separate eligibility controls. Production OTP deployment, credential rotation, hosting continuity confirmation and authenticated production regression testing remain pending. Never publish credentials, OTP codes, production data or database backups.


## Email OTP and Password Recovery

TrabahoTa! v2.2.0 introduces email-based verification for
registration, login and password recovery.

### Authentication workflow

1. The user registers or submits valid login credentials.
2. The backend generates a six-digit verification code.
3. Brevo delivers the code through its transactional email API.
4. The user submits the code within five minutes.
5. The backend validates the challenge and pending session.
6. Successful authentication establishes a role-based session.

### Security controls

- Cryptographically generated six-digit OTPs.
- HMAC-SHA256 OTP digest storage.
- Five-minute OTP expiration.
- Maximum of five verification attempts per challenge.
- 60-second resend cooldown.
- Authentication request rate limiting.
- Session-bound verification challenges.
- Single-use OTP enforcement.
- Password reset invalidation of previous sessions.
- Authentication and password recovery audit logging.

### Additional REST API operations

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/otp/verify` | Verify authentication code |
| POST | `/api/auth/otp/resend` | Request another verification code |
| POST | `/api/auth/password-reset/request` | Start password recovery |
| POST | `/api/auth/password-reset/confirm` | Confirm password reset |

### Additional environment variables

| Variable | Purpose |
|---|---|
| BREVO_API_KEY | Transactional email API credential |
| BREVO_SENDER_EMAIL | Verified sender address |
| BREVO_SENDER_NAME | Sender display name |
| OTP_SECRET_KEY | Dedicated OTP HMAC secret |

Keep credentials outside source control. Configure a persistent,
independently generated OTP secret for production.

### Validation

| Test suite | Result |
|---|---|
| SQLite schema migration | 8/8 |
| Authentication integration | 29/29 |
| Password recovery | 24/24 |
| Frontend/backend audit definitions | 27/27 |
| PostgreSQL migration | Passed |
| PostgreSQL authentication and concurrency | 33/33 |

The PostgreSQL concurrency test confirmed that only one of two
simultaneous verification requests authenticated successfully.
Automated authentication tests used simulated email delivery.
Actual email delivery and company account recovery were also
tested locally.

These results do not constitute a comprehensive security audit.
