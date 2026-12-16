"""Email OTP-based password recovery."""

import re
import time
import secrets

from flask import (
    Blueprint,
    jsonify,
    request,
    session,
    current_app
)

from werkzeug.security import generate_password_hash

from database import get_db_connection

from auth_otp import get_otp_secret

from audit_utils import create_audit_log

from otp_utils import (
    execute,
    issue_otp,
    verify_otp,
    take_rate_limit,
    invalidate_user_challenges,
    OTPRateLimitError
)

from email_utils import (
    send_otp_email,
    send_email,
    EmailDeliveryError
)


recovery_api = Blueprint("recovery_api", __name__)

RESET_MESSAGE = (
    "If an eligible account exists, "
    "a password reset code has been sent."
)


@recovery_api.route(
    "/api/auth/password-reset/request",
    methods=["POST"]
)
def request_password_reset():
    started = time.monotonic()

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request."}), 400

    email = data.get("email")

    if not isinstance(email, str):
        return jsonify({"error": "Invalid email."}), 400

    email = email.strip().lower()

    if (
        len(email) > 254
        or not re.fullmatch(
            r"[^@\s]+@[^@\s]+\.[^@\s]+", email
        )
    ):
        return jsonify({"error": "Invalid email."}), 400

    secret = get_otp_secret()
    challenge_id = secrets.token_urlsafe(32)

    connection = get_db_connection()

    try:
        allowed = take_rate_limit(
            connection,
            secret,
            "password-reset-account",
            email,
            3,
            900
        )

        if allowed:
            user = execute(connection, """
                SELECT id, email, role, auth_version
                FROM users
                WHERE email = ?
                  AND NOT EXISTS (
                      SELECT 1 FROM companies c
                      WHERE c.user_id = users.id
                        AND c.deleted_at IS NOT NULL
                  )
            """, (email,)).fetchone()

            if user is not None:
                try:
                    challenge = issue_otp(
                        connection,
                        secret,
                        user["id"],
                        "password_reset",
                        user["auth_version"]
                    )

                except OTPRateLimitError:
                    challenge = None

                if challenge is not None:
                    challenge_id = challenge["challenge_id"]

                    create_audit_log(
                        connection,
                        action="OTP_ISSUED",
                        resource_type="authentication",
                        actor_user_id=user["id"],
                        actor_role=user["role"]
                    )

                    connection.commit()

                    try:
                        send_otp_email(
                            user["email"],
                            challenge["code"],
                            "password_reset"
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

    finally:
        connection.close()

    session["reset_challenge_id"] = challenge_id

    elapsed = time.monotonic() - started

    if elapsed < 2:
        time.sleep(2 - elapsed)

    return jsonify({
        "message": RESET_MESSAGE,
        "challenge_id": challenge_id,
        "expires_in": 300
    }), 202


@recovery_api.route(
    "/api/auth/password-reset/confirm",
    methods=["POST"]
)
def confirm_password_reset():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request."}), 400

    challenge_id = data.get("challenge_id")
    code = data.get("code")
    password = data.get("password")
    confirmation = data.get("password_confirmation")

    if (
        not isinstance(challenge_id, str)
        or challenge_id != session.get("reset_challenge_id")
    ):
        return jsonify({
            "error": "Invalid or expired recovery session."
        }), 400

    if (
        not isinstance(password, str)
        or not 8 <= len(password) <= 128
    ):
        return jsonify({
            "error": "Password must contain 8 to 128 characters."
        }), 400

    if password != confirmation:
        return jsonify({
            "error": "Passwords do not match."
        }), 400

    connection = get_db_connection()

    try:
        result = verify_otp(
            connection,
            get_otp_secret(),
            challenge_id,
            "password_reset",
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

        user = execute(connection, """
            SELECT id, email, role, auth_version
            FROM users
            WHERE id = ?
              AND NOT EXISTS (
                  SELECT 1 FROM companies c
                  WHERE c.user_id = users.id
                    AND c.deleted_at IS NOT NULL
              )
        """, (result["user_id"],)).fetchone()

        if (
            user is None
            or user["auth_version"] != result["auth_version"]
        ):
            connection.commit()

            return jsonify({
                "error": "Recovery session is no longer valid."
            }), 400

        cursor = execute(connection, """
            UPDATE users
            SET password_hash = ?,
                auth_version = auth_version + 1
            WHERE id = ?
              AND auth_version = ?
        """, (
            generate_password_hash(password),
            user["id"],
            user["auth_version"]
        ))

        if cursor.rowcount != 1:
            connection.rollback()

            return jsonify({
                "error": "Recovery session is no longer valid."
            }), 409

        invalidate_user_challenges(
            connection,
            user["id"]
        )

        for action in ("OTP_VERIFIED", "PASSWORD_RESET"):
            create_audit_log(
                connection,
                action=action,
                resource_type="authentication",
                actor_user_id=user["id"],
                actor_role=user["role"]
            )

        connection.commit()

        session.clear()

        try:
            send_email(
                user["email"],
                "TrabahoTa! - Password changed",
                "Your TrabahoTa! password has been changed.\n\n"
                "If you did not request this change, "
                "contact the project administrator immediately."
            )

        except EmailDeliveryError:
            current_app.logger.warning(
                "Password reset notification delivery failed."
            )

        return jsonify({
            "message": "Password reset successful. Please log in again."
        }), 200

    finally:
        connection.close()
