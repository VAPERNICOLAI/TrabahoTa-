"""OTP authentication integration."""

import os
import time

from flask import (
    Blueprint,
    jsonify,
    request,
    session
)

from database import get_db_connection, USE_POSTGRES
from audit_utils import create_audit_log

from otp_utils import (
    execute,
    issue_otp,
    verify_otp,
    take_rate_limit,
    OTPRateLimitError
)

from email_utils import (
    send_otp_email,
    EmailDeliveryError
)


otp_api = Blueprint("otp_api", __name__)


def get_otp_secret():
    return os.environ.get("OTP_SECRET_KEY", "")


def otp_configured():
    return (
        len(get_otp_secret().encode()) >= 32
        and bool(os.environ.get("BREVO_API_KEY"))
        and bool(os.environ.get("BREVO_SENDER_EMAIL"))
    )


def begin_otp(
    connection, user, purpose,
    registration=False, resend=False
):
    if not resend:
        session.clear()

    if not otp_configured():
        return jsonify({
            "error": "Email verification is temporarily unavailable."
        }), 503

    try:
        challenge = issue_otp(
            connection,
            get_otp_secret(),
            user["id"],
            purpose,
            user["auth_version"]
        )

    except OTPRateLimitError as error:
        connection.commit()

        return jsonify({
            "error": str(error)
        }), 429

    create_audit_log(
        connection,
        action="OTP_ISSUED",
        resource_type="authentication",
        actor_user_id=user["id"],
        actor_role=user["role"]
    )

    connection.commit()

    session.clear()
    session["pending_challenge_id"] = challenge["challenge_id"]
    session["pending_purpose"] = purpose

    try:
        send_otp_email(
            user["email"],
            challenge["code"],
            purpose
        )

    except EmailDeliveryError:
        create_audit_log(
            connection,
            action="OTP_DELIVERY_FAILED",
            resource_type="authentication",
            actor_user_id=user["id"],
            actor_role=user["role"],
            outcome="failure"
        )

        connection.commit()

        message = (
            "Account created, but the verification email could "
            "not be sent. Please try logging in later."
            if registration else
            "Verification email could not be sent. "
            "Please try again later."
        )

        return jsonify({
            "error": message,
            "otp_required": True,
            "challenge_id": challenge["challenge_id"],
            "purpose": purpose
        }), 503

    return jsonify({
        "message": "A verification code has been sent to your email.",
        "otp_required": True,
        "challenge_id": challenge["challenge_id"],
        "purpose": purpose,
        "expires_in": challenge["expires_in"]
    }), 201 if registration else 202


@otp_api.route("/api/auth/otp/verify", methods=["POST"])
def verify_login_otp():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "error": "Invalid verification request."
        }), 400

    challenge_id = data.get("challenge_id")
    code = data.get("code")

    purpose = session.get("pending_purpose")

    if (
        not isinstance(challenge_id, str)
        or challenge_id != session.get("pending_challenge_id")
        or purpose not in ("login", "email_verification")
    ):
        return jsonify({
            "error": "Invalid or expired verification session."
        }), 400

    connection = get_db_connection()

    try:
        result = verify_otp(
            connection,
            get_otp_secret(),
            challenge_id,
            purpose,
            code
        )

        if result is None:
            create_audit_log(
                connection,
                action="OTP_FAILED",
                resource_type="authentication",
                outcome="failure"
            )

            connection.commit()

            return jsonify({
                "error": "Invalid or expired verification code."
            }), 400

        query = """
            SELECT id, full_name, email, role,
                   is_verified, email_verified_at,
                   auth_version
            FROM users
            WHERE id = ?
              AND NOT EXISTS (
                  SELECT 1 FROM companies c
                  WHERE c.user_id = users.id
                    AND c.deleted_at IS NOT NULL
              )
        """

        if USE_POSTGRES:
            query += " FOR UPDATE"

        user = execute(
            connection,
            query,
            (result["user_id"],)
        ).fetchone()

        if (
            user is None
            or user["auth_version"] != result["auth_version"]
        ):
            connection.commit()
            session.clear()

            return jsonify({
                "error": "Verification session is no longer valid."
            }), 401

        if user["email_verified_at"] is None:
            execute(connection, """
                UPDATE users
                SET email_verified_at = CURRENT_TIMESTAMP
                WHERE id = ?
            """, (user["id"],))

            create_audit_log(
                connection,
                action="EMAIL_VERIFIED",
                resource_type="authentication",
                actor_user_id=user["id"],
                actor_role=user["role"]
            )

        for action in ("OTP_VERIFIED", "LOGIN_SUCCESS"):
            create_audit_log(
                connection,
                action=action,
                resource_type="authentication",
                actor_user_id=user["id"],
                actor_role=user["role"]
            )

        connection.commit()

        session.clear()
        session.permanent = True
        session["user_id"] = user["id"]
        session["role"] = user["role"]
        session["auth_version"] = user["auth_version"]

        return jsonify({
            "message": "Authentication successful.",
            "user": {
                "id": user["id"],
                "full_name": user["full_name"],
                "email": user["email"],
                "role": user["role"],
                "is_verified": bool(user["is_verified"]),
                "email_verified": True
            }
        }), 200

    finally:
        connection.close()



@otp_api.route("/api/auth/otp/resend", methods=["POST"])
def resend_login_otp():
    challenge_id = session.get("pending_challenge_id")
    purpose = session.get("pending_purpose")

    if not challenge_id or purpose not in (
        "login", "email_verification"
    ):
        return jsonify({
            "error": "Please restart authentication."
        }), 400

    connection = get_db_connection()

    try:
        user = execute(connection, """
            SELECT u.id, u.email, u.role, u.auth_version
            FROM users u
            JOIN otp_challenges o ON o.user_id = u.id
            WHERE o.challenge_id = ?
              AND o.purpose = ?
              AND o.consumed_at IS NULL
              AND o.auth_version = u.auth_version
              AND o.created_at >= ?
              AND NOT EXISTS (
                  SELECT 1 FROM companies c
                  WHERE c.user_id = u.id
                    AND c.deleted_at IS NOT NULL
              )
        """, (
            challenge_id,
            purpose,
            int(time.time()) - 1800
        )).fetchone()

        if user is None:
            session.clear()

            return jsonify({
                "error": "Please restart authentication."
            }), 400

        return begin_otp(
            connection,
            user,
            purpose,
            resend=True
        )

    finally:
        connection.close()


def install_otp_auth(app):
    app.register_blueprint(otp_api)

    @app.before_request
    def enforce_authentication_security():
        if not request.path.startswith("/api/"):
            return None

        if "user_id" in session:
            connection = get_db_connection()

            try:
                user = execute(connection, """
                    SELECT role, email_verified_at, auth_version
                    FROM users
                    WHERE id = ?
                      AND NOT EXISTS (
                          SELECT 1 FROM companies c
                          WHERE c.user_id = users.id
                            AND c.deleted_at IS NOT NULL
                      )
                """, (session["user_id"],)).fetchone()

                if (
                    user is None
                    or user["email_verified_at"] is None
                    or user["role"] != session.get("role")
                    or user["auth_version"]
                        != session.get("auth_version")
                ):
                    session.clear()

            finally:
                connection.close()

        limits = {
            "/api/auth/login": 100,
            "/api/auth/register": 20,
            "/api/auth/otp/verify": 100,
            "/api/auth/otp/resend": 10,
            "/api/auth/password-reset/request": 20,
            "/api/auth/password-reset/confirm": 60,
        }

        if (
            request.method != "POST"
            or request.path not in limits
        ):
            return None

        if not otp_configured():
            return jsonify({
                "error": "Authentication service is temporarily unavailable."
            }), 503

        connection = get_db_connection()

        try:
            secret = get_otp_secret()
            now = int(time.time())

            execute(connection, """
                DELETE FROM auth_rate_limits
                WHERE window_start < ?
            """, (now - 86400,))

            allowed = take_rate_limit(
                connection,
                secret,
                request.path,
                request.remote_addr or "unknown",
                limits[request.path],
                300,
                now
            )

            if allowed and request.path == "/api/auth/login":
                data = request.get_json(silent=True)

                if isinstance(data, dict):
                    email = data.get("email")

                    if isinstance(email, str) and len(email) <= 254:
                        allowed = take_rate_limit(
                            connection,
                            secret,
                            "login-account",
                            email.strip().lower(),
                            10,
                            900,
                            now
                        )

            connection.commit()

            if not allowed:
                return jsonify({
                    "error": "Too many requests. Please try again later."
                }), 429

        finally:
            connection.close()

        return None

    @app.after_request
    def protect_authentication_responses(response):
        if request.path.startswith("/api/auth/"):
            response.headers["Cache-Control"] = "no-store, private"
            response.headers["X-Content-Type-Options"] = "nosniff"

        return response
