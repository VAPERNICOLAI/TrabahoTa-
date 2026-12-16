# TrabahoTa! — Entity Relationship Diagram

ITCC 14 • SDG 8 • Ten-table relational model • PostgreSQL production / SQLite development

```mermaid
erDiagram
    users ||--o| companies : owns
    users ||--o| student_profiles : maintains
    users ||--o| student_resumes : uploads
    users ||--o| student_profile_images : uploads
    users ||--o{ applications : submits
    users ||--o{ notifications : receives
    companies ||--o| company_logos : owns
    companies ||--o{ opportunities : publishes
    opportunities ||--o{ applications : receives
    users ||--o{ otp_challenges : receives

    otp_challenges {
        TEXT challenge_id PK
        INTEGER user_id FK
        TEXT purpose
        TEXT code_digest
        INTEGER auth_version
        BIGINT created_at
        BIGINT expires_at
        INTEGER attempts_remaining
        BIGINT consumed_at
    }

    auth_rate_limits {
        TEXT limit_key PK
        BIGINT window_start
        INTEGER request_count
    }

    users {
        TIMESTAMP email_verified_at
        INTEGER auth_version
        integer id PK
        text full_name
        text email UK
        text password_hash
        text role
        integer is_verified
        timestamp created_at
    }
    companies {
        integer id PK
        integer user_id FK,UK
        text company_name
        text description
        integer is_approved
        timestamp deleted_at
    }
    opportunities {
        integer id PK
        integer company_id FK
        text title
        text description
        text opportunity_type
        text location
        date deadline
        text status
        timestamp created_at
        timestamp deleted_at
    }
    applications {
        integer id PK
        integer student_id FK
        integer opportunity_id FK
        text status
        timestamp applied_at
        timestamp withdrawn_at
    }
    student_profiles {
        integer user_id PK,FK
        text student_number UK
        text college
        text degree_program
        integer year_level
        text contact_number
        text bio
        text skills
        text qualifications
        timestamp updated_at
    }
    student_resumes {
        integer user_id PK,FK
        text file_name
        text mime_type
        integer file_size
        bytea file_data
        timestamp uploaded_at
        timestamp updated_at
    }
    student_profile_images {
        integer user_id PK,FK
        text mime_type
        integer file_size
        bytea image_data
        integer width
        integer height
        timestamp updated_at
    }
    company_logos {
        integer company_id PK,FK
        text mime_type
        integer file_size
        bytea image_data
        integer width
        integer height
        timestamp updated_at
    }
    audit_logs {
        integer id PK
        integer actor_user_id
        text actor_role
        text action
        text resource_type
        integer resource_id
        text outcome
        text details
        timestamp created_at
    }
    notifications {
        integer id PK
        integer user_id FK
        text notification_type
        text title
        text message
        integer is_read
        timestamp created_at
        timestamp read_at
    }
```

## Key constraints

- Each company has one unique owner account; a user can own zero or one company.
- Student profile, résumé and image use the student user ID as primary and foreign key. Company logo uses company ID as primary and foreign key.
- `applications` enforces a composite uniqueness rule on `(student_id, opportunity_id)`; withdrawing does not free that pair for reuse.
- `notifications.is_read` is constrained to 0 or 1; `idx_notifications_user` indexes `(user_id, is_read, id)`.
- `deleted_at` is nullable for companies/opportunities; archive operations retain referenced history instead of physically deleting those records.
- `withdrawn_at` is nullable; legacy withdrawn rows may lack a recorded timestamp.
- PostgreSQL stores binary content as `bytea`; SQLite uses `BLOB`.
- User roles, approval and verification are also enforced by the application layer.

## Physical schema constraints

- `users.role`: CHECK student/company/admin; email is NOT NULL and UNIQUE; full_name and password_hash are NOT NULL. `is_verified` defaults to 0; `companies.is_approved` defaults to 0. Neither flag has a database CHECK, unlike notifications.is_read.
- `opportunities.status` defaults to open; `applications.status` defaults to submitted. Allowed statuses/types and lifecycle transitions are enforced in Flask, not by SQL CHECK constraints. Opportunity location and deadline may be NULL.
- `student_profiles.year_level`: CHECK 1–6, nullable. Student number is unique and nullable.
- `student_resumes`: file_name, mime_type, file_size and file_data are NOT NULL; PDF only; file size 1–2,097,152 bytes; stored length equals file_size.
- Image tables: MIME type image/webp; dimensions 1–512; stored size 1–2,097,152 bytes; binary length equals file_size. All image metadata except updated_at are NOT NULL.
- Cascading deletion exists for student_profiles, student_resumes, student_profile_images, notifications (from users), and company_logos (from companies). Core company, opportunity and application foreign keys use the default NO ACTION behavior. Archive actions are logical, not physical deletion.
- Identity integer primary keys are generated by PostgreSQL; SQLite uses AUTOINCREMENT. Timestamps use CURRENT_TIMESTAMP defaults where declared; audit_logs.created_at is NOT NULL.

**Verification scope:** Reconciled against the uploaded backend/database.py. Production workflow 49327865271 verified all nine expected tables and three audit columns, not every individual constraint.

## Activity audit records (Step 62)

`audit_logs` deliberately has no physical foreign key on actor_user_id or resource_id; historical IDs survive account deletion. Actor role and outcome have CHECK constraints. Timestamp is NOT NULL with CURRENT_TIMESTAMP default. Indexes cover creation time/id, actor/id and action/outcome/id. Current actor names are resolved by LEFT JOIN; names are not historical snapshots. The administrator endpoint is read-only. The audit table was also confirmed during the isolated restoration of the previous production backup.


## OTP authentication and password recovery

The v2.2.0 schema contains 12 relational tables.

### users

- `email_verified_at` records successful email ownership verification.
- `auth_version` defaults to zero and supports session invalidation.
- Administrative verification remains independent of email verification.

### otp_challenges

- Primary key: `challenge_id`.
- Foreign key: `user_id` references `users.id` with ON DELETE CASCADE.
- Unique constraint: `(user_id, purpose)`.
- Purposes: email_verification, login and password_reset.
- OTP values are represented by HMAC-SHA256 digests.
- Verification attempts are limited to five per challenge.
- Expiration must occur after creation.
- Consumption timestamps support single-use enforcement.
- Expiration index: `idx_otp_expiration`.

### auth_rate_limits

- Primary key: `limit_key`.
- Maintains request counts within defined time windows.
- Request counts cannot be negative.
- Window index: `idx_auth_rate_window`.
- No direct user foreign key is required for hashed rate-limit keys.

### Migration validation

An isolated PostgreSQL 18 migration from the previous 10-table
schema to the upgraded 12-table schema was completed successfully.
Repeated initialization preserved the synthetic existing account,
password hash and original tables.
