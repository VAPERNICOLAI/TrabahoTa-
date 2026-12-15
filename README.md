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

Browser (HTML, CSS, JavaScript) → Netlify `/api` proxy → Flask/Gunicorn on Render → PostgreSQL. Local development uses SQLite. The project exposes 51 REST operations and ten relational tables. PDF résumés and processed images are stored in database binary columns. Authentication uses Flask session cookies rather than JWT, with role and resource-ownership checks and an Origin check on mutating API requests.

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

- `docs/openapi.yaml`: OpenAPI 3.0.3 description of the 51 implemented operations (source-reconciled request/response documentation; image input details delegated to image_utils.py).
- `docs/ERD.md`: ten-table entity relationship diagram and constraints (reconciled against backend/database.py).

## Verification evidence

- 39/39 isolated SQLite professor-feedback functional checks passed.
- 37/37 isolated SQLite notification functional checks passed.
- Production PostgreSQL verification workflow 49327865271 completed successfully and found all nine expected tables and the three new audit columns.
- Production direct and proxied health checks returned database connected. Both notification GET endpoints returned HTTP 401 without login. Deployed notification JavaScript matched the local file and both dashboard pages include it.
- Encrypted production backup run 49316497153 completed and the artifact was downloaded.

## Activity audit release

Step 62 records 21 authentication, authorization and business event types. Administrators can retrieve and filter records at `GET /api/admin/audit-logs`. The frontend refreshes every 30 seconds while visible. Developer-reported checks: 225 automated assertions, five local browser checks and ten live browser checks passed before the visual revision. Encrypted backup workflow 49561455197 succeeded; download and restore verification remain necessary.

## Limitations and future work

Email ownership verification is not automated. Manual verification and approval are implemented, but are not independent proof of email ownership or company identity. Full backup restoration, credential rotation, comprehensive security/concurrency testing and final authenticated production browser testing are outstanding. The shared visual design refresh is included; authenticated regression testing of this revision is pending. The previously reported Render database expiration is December 17, 2026; confirm the current plan/expiration and arrange continuity before then. Do not publish credentials, production data or backup files.
