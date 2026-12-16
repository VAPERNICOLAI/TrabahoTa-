"""Secure OTP challenges and authentication rate limits."""

import hashlib
import hmac
import secrets
import time

from database import USE_POSTGRES


OTP_LIFETIME = 300
OTP_MAX_ATTEMPTS = 5
OTP_RESEND_COOLDOWN = 60
OTP_HOURLY_LIMIT = 5

OTP_PURPOSES = {
    "email_verification",
    "login",
    "password_reset",
}


class OTPRateLimitError(Exception):
    pass


def execute(connection, query, params=()):
    if USE_POSTGRES:
        query = query.replace("?", "%s")

    return connection.execute(query, params)


def keyed_digest(secret, value):
    if not isinstance(secret, str) or len(secret.encode()) < 32:
        raise ValueError("OTP secret must contain at least 32 bytes")

    return hmac.new(
        secret.encode("utf-8"),
        value.encode("utf-8"),
        hashlib.sha256
    ).hexdigest()


def generate_otp():
    return f"{secrets.randbelow(1000000):06d}"


def otp_digest(secret, challenge_id, purpose, code):
    return keyed_digest(
        secret,
        f"otp:{challenge_id}:{purpose}:{code}"
    )


def take_rate_limit(
    connection,
    secret,
    scope,
    identity,
    limit,
    seconds,
    now=None
):
    if type(limit) is not int or limit < 1:
        raise ValueError("Invalid rate limit")

    if type(seconds) is not int or seconds < 1:
        raise ValueError("Invalid rate window")

    now = int(time.time()) if now is None else int(now)

    window_start = now - (now % seconds)

    key = keyed_digest(
        secret,
        f"rate:{scope}:{seconds}:{identity}"
    )

    cursor = execute(connection, """
        INSERT INTO auth_rate_limits (
            limit_key, window_start, request_count
        )
        VALUES (?, ?, 1)
        ON CONFLICT (limit_key) DO UPDATE SET
            request_count = CASE
                WHEN auth_rate_limits.window_start
                     < excluded.window_start
                THEN 1
                ELSE auth_rate_limits.request_count + 1
            END,
            window_start = excluded.window_start
        WHERE
            auth_rate_limits.window_start
                < excluded.window_start
            OR (
                auth_rate_limits.window_start
                    = excluded.window_start
                AND auth_rate_limits.request_count < ?
            )
    """, (key, window_start, limit))

    return cursor.rowcount == 1


def issue_otp(
    connection,
    secret,
    user_id,
    purpose,
    auth_version,
    now=None
):
    if purpose not in OTP_PURPOSES:
        raise ValueError("Invalid OTP purpose")

    if type(user_id) is not int or user_id < 1:
        raise ValueError("Invalid user identifier")

    now = int(time.time()) if now is None else int(now)

    current = execute(connection, """
        SELECT created_at
        FROM otp_challenges
        WHERE user_id = ? AND purpose = ?
    """, (user_id, purpose)).fetchone()

    if current and (
        now - current["created_at"] < OTP_RESEND_COOLDOWN
    ):
        raise OTPRateLimitError(
            "Please wait before requesting another code."
        )

    if not take_rate_limit(
        connection,
        secret,
        "otp-issuance:" + purpose,
        str(user_id),
        OTP_HOURLY_LIMIT,
        3600,
        now
    ):
        raise OTPRateLimitError(
            "Too many code requests. Please try again later."
        )

    challenge_id = secrets.token_urlsafe(32)
    code = generate_otp()

    digest = otp_digest(
        secret,
        challenge_id,
        purpose,
        code
    )

    cursor = execute(connection, """
        INSERT INTO otp_challenges (
            challenge_id,
            user_id,
            purpose,
            code_digest,
            auth_version,
            created_at,
            expires_at,
            attempts_remaining,
            consumed_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)
        ON CONFLICT (user_id, purpose) DO UPDATE SET
            challenge_id = excluded.challenge_id,
            code_digest = excluded.code_digest,
            auth_version = excluded.auth_version,
            created_at = excluded.created_at,
            expires_at = excluded.expires_at,
            attempts_remaining = excluded.attempts_remaining,
            consumed_at = NULL
        WHERE otp_challenges.created_at <= ?
    """, (
        challenge_id,
        user_id,
        purpose,
        digest,
        auth_version,
        now,
        now + OTP_LIFETIME,
        OTP_MAX_ATTEMPTS,
        now - OTP_RESEND_COOLDOWN
    ))

    if cursor.rowcount != 1:
        raise OTPRateLimitError(
            "Please wait before requesting another code."
        )

    return {
        "challenge_id": challenge_id,
        "code": code,
        "expires_in": OTP_LIFETIME,
    }


def verify_otp(
    connection,
    secret,
    challenge_id,
    purpose,
    code,
    now=None
):
    if purpose not in OTP_PURPOSES:
        return None

    if not isinstance(challenge_id, str):
        return None

    if not 20 <= len(challenge_id) <= 128:
        return None

    if not isinstance(code, str):
        return None

    if len(code) != 6 or not code.isascii() or not code.isdigit():
        return None

    now = int(time.time()) if now is None else int(now)

    if not take_rate_limit(
        connection,
        secret,
        "otp-verification",
        challenge_id,
        OTP_MAX_ATTEMPTS,
        OTP_LIFETIME,
        now
    ):
        return None

    row = execute(connection, """
        UPDATE otp_challenges
        SET attempts_remaining = attempts_remaining - 1
        WHERE challenge_id = ?
          AND purpose = ?
          AND consumed_at IS NULL
          AND expires_at > ?
          AND attempts_remaining > 0
        RETURNING user_id, code_digest, auth_version
    """, (challenge_id, purpose, now)).fetchone()

    if row is None:
        return None

    supplied_digest = otp_digest(
        secret,
        challenge_id,
        purpose,
        code
    )

    if not hmac.compare_digest(
        row["code_digest"],
        supplied_digest
    ):
        return None

    execute(connection, """
        UPDATE otp_challenges
        SET consumed_at = ?
        WHERE challenge_id = ?
          AND consumed_at IS NULL
    """, (now, challenge_id))

    return {
        "user_id": row["user_id"],
        "auth_version": row["auth_version"],
        "purpose": purpose,
    }


def invalidate_user_challenges(connection, user_id):
    execute(connection, """
        DELETE FROM otp_challenges
        WHERE user_id = ?
    """, (user_id,))
