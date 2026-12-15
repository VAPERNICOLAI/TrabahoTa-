# TrabahoTa! — Defense guide
ITCC 14 · Xavier University – Ateneo de Cagayan · Earl Nicomedes Lyle Cainglet

## Opening (45 seconds)
Good day. My project is TrabahoTa! — From Tambay to Trabaho, a REST-based web service for Xavier University students and participating companies. It addresses fragmented career opportunity announcements and application tracking by providing a centralized portal. It aligns with SDG 8 through access to employment, internships and OJT. This demonstrates technical workflows, not measured employment outcomes.

## Demonstration sequence (5–7 minutes)
1. Open the homepage and introduce the three roles. Show the revised login page only after it is deployed and verified.
2. Sign in as a verified synthetic student; show profile, résumé and opportunities. Explain the XU email-domain rule and manual verification.
3. Switch to an approved synthetic company in a separate browser session; create a sample opportunity, then show editing and the applicant view.
4. Return to the student, apply once, show tracking and a duplicate rejection if convenient.
5. Company reviews the application and moves submitted to under_review, then interview or a final decision. Student sees notification and status.
6. Admin displays verification, approval and monitoring pages; open Activity & Audit Logs, search for an event, filter by role and show read-only history.
7. Show Swagger inventory, database ERD and architecture. Run a health check and an anonymous audit GET (401) if needed.

## Likely panel questions
**Why REST?** Resource-oriented endpoints, HTTP methods/status codes and a documented contract decouple the browser from persistence. This implementation uses Flask session cookies rather than a fully stateless token architecture.

**Where is CRUD?** Approved companies create, read, update and archive opportunities. DELETE is intentionally logical to preserve related applications. Profile and file operations have narrower role/ownership restrictions.

**How is an XU student verified?** Registration requires the XU email domain and a manual administrator eligibility decision. Automated email ownership proof is not implemented.

**What prevents duplicate and late applications?** Backend validation checks verification, availability, deadlines and uniqueness of student/opportunity. The unique database pair also prevents duplicates. Withdrawal does not permit reapplication.

**What protects private files?** Flask session and role checks, approved owning company lookup, constrained upload types/sizes, and private file endpoints. Password hashes are not returned by the audit endpoint.

**How are audit logs different from notifications?** Notifications inform recipients of workflow changes. Audit logs record server-side activity for administrators, with actor role, action, outcome, timestamp and resource identifiers. No client write API exists. Logs are not tamper-proof.

**Why PostgreSQL and SQLite?** PostgreSQL provides persistent production storage; SQLite supports isolated local development/tests. Parameterized SQL and a database adapter support both. Database constraints and migrations must be checked on production.

**What remains?** Hosting continuity, restoration testing, credential rotation, full concurrency/security coverage, automated email ownership verification and audit retention policy. Report current status honestly.

## Final release checklist
- Confirm Render database expiration and arrange continuity; download and verify the encrypted backup from workflow 49561455197. A successful workflow is not proof of restoration.
- Validate revised YAML in Swagger Editor and confirm deployment revision.
- Perform authenticated GUI regression before claiming revised UI is live.
- Use only non-personal demonstration records; preserve audit history and do not bulk-delete production records without review and verified backup.
