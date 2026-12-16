"""TrabahoTa transactional email delivery."""

import os
import json
import re

from urllib.request import (
    Request,
    build_opener,
    HTTPRedirectHandler
)

from urllib.error import HTTPError, URLError


BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"


class EmailDeliveryError(Exception):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(
        self, req, fp, code, msg, headers, newurl
    ):
        return None


def send_email(recipient, subject, body):
    api_key = os.environ.get("BREVO_API_KEY")
    sender_email = os.environ.get("BREVO_SENDER_EMAIL")
    sender_name = os.environ.get(
        "BREVO_SENDER_NAME", "TrabahoTa!"
    )

    if not api_key or not sender_email:
        raise EmailDeliveryError(
            "Email service is not configured."
        )

    if (
        not isinstance(recipient, str)
        or len(recipient) > 254
        or not re.fullmatch(
            r"[^@\s]+@[^@\s]+\.[^@\s]+",
            recipient
        )
    ):
        raise ValueError("Invalid recipient email")

    payload = {
        "sender": {
            "name": sender_name,
            "email": sender_email
        },
        "to": [
            {"email": recipient}
        ],
        "subject": subject,
        "textContent": body
    }

    request = Request(
        BREVO_API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "api-key": api_key,
            "Content-Type": "application/json",
            "Accept": "application/json"
        },
        method="POST"
    )

    try:
        opener = build_opener(NoRedirect())

        with opener.open(request, timeout=10) as response:
            if response.status != 201:
                raise EmailDeliveryError(
                    "Email provider rejected the request."
                )

        return True

    except HTTPError as error:
        raise EmailDeliveryError(
            f"Email provider returned HTTP {error.code}."
        ) from None

    except (URLError, TimeoutError, OSError):
        raise EmailDeliveryError(
            "Unable to connect to email provider."
        ) from None


def send_otp_email(recipient, code, purpose):
    if (
        not isinstance(code, str)
        or len(code) != 6
        or not code.isascii()
        or not code.isdigit()
    ):
        raise ValueError("Invalid verification code")

    subjects = {
        "email_verification": "Verify your email address",
        "login": "Login verification code",
        "password_reset": "Password reset verification"
    }

    if purpose not in subjects:
        raise ValueError("Invalid email purpose")

    body = (
        "Hello!\n\n"
        f"Your TrabahoTa! verification code is: {code}\n\n"
        "This code expires in 5 minutes.\n"
        "Do not share this code with anyone.\n\n"
        "If you did not request this code, "
        "you may safely ignore this email.\n\n"
        "TrabahoTa!\n"
        "From Tambay to Trabaho\n"
        "XU ITCC 14 Student Project"
    )

    return send_email(
        recipient,
        f"TrabahoTa! - {subjects[purpose]}",
        body
    )
