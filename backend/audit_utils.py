"""
TrabahoTa! centralized activity and security audit logging.
"""

from database import USE_POSTGRES


AUDIT_ACTIONS = {
    "LOGIN_SUCCESS",
    "LOGIN_FAILED",
    "LOGOUT",
    "REGISTER",
    "STUDENT_VERIFICATION",
    "COMPANY_APPROVAL",
    "OPPORTUNITY_CREATE",
    "OPPORTUNITY_UPDATE",
    "OPPORTUNITY_ARCHIVE",
    "COMPANY_ARCHIVE",
    "APPLICATION_SUBMIT",
    "APPLICATION_STATUS_UPDATE",
    "APPLICATION_WITHDRAW",
    "PROFILE_UPDATE",
    "RESUME_UPLOAD",
    "RESUME_DELETE",
    "PROFILE_IMAGE_UPLOAD",
    "PROFILE_IMAGE_DELETE",
    "COMPANY_LOGO_UPLOAD",
    "COMPANY_LOGO_DELETE",
    "ACCESS_DENIED",
    "OTP_ISSUED",
    "OTP_VERIFIED",
    "OTP_FAILED",
    "OTP_DELIVERY_FAILED",
    "EMAIL_VERIFIED",
    "PASSWORD_RESET",
}

AUDIT_ROLES = {
    "student", "company", "admin", "anonymous", "system"
}

AUDIT_OUTCOMES = {
    "success", "failure", "denied"
}

AUDIT_RESOURCES = {
    "authentication",
    "user",
    "student",
    "company",
    "opportunity",
    "application",
    "profile",
    "resume",
    "profile_image",
    "company_logo",
    "api",
}

AUDIT_DETAILS = {
    "LOGIN_SUCCESS": "Account authenticated successfully",
    "LOGIN_FAILED": "Authentication attempt failed",
    "LOGOUT": "Account logged out",
    "REGISTER": "New account registered",
    "STUDENT_VERIFICATION": "Student verification changed",
    "COMPANY_APPROVAL": "Company approval changed",
    "OPPORTUNITY_CREATE": "Opportunity created",
    "OPPORTUNITY_UPDATE": "Opportunity updated",
    "OPPORTUNITY_ARCHIVE": "Opportunity archived",
    "COMPANY_ARCHIVE": "Company archived",
    "APPLICATION_SUBMIT": "Application submitted",
    "APPLICATION_STATUS_UPDATE": "Application status changed",
    "APPLICATION_WITHDRAW": "Application withdrawn",
    "PROFILE_UPDATE": "Profile information updated",
    "RESUME_UPLOAD": "Resume uploaded or replaced",
    "RESUME_DELETE": "Resume removed",
    "PROFILE_IMAGE_UPLOAD": "Profile picture uploaded or replaced",
    "PROFILE_IMAGE_DELETE": "Profile picture removed",
    "COMPANY_LOGO_UPLOAD": "Company logo uploaded or replaced",
    "COMPANY_LOGO_DELETE": "Company logo removed",
    "ACCESS_DENIED": "Protected resource access denied",
    "OTP_ISSUED": "Authentication verification code issued",
    "OTP_VERIFIED": "Authentication verification code accepted",
    "OTP_FAILED": "Authentication verification attempt failed",
    "OTP_DELIVERY_FAILED": "Verification email delivery failed",
    "EMAIL_VERIFIED": "Email ownership verified",
    "PASSWORD_RESET": "Account password reset successfully",
}


def create_audit_log(
    connection,
    action,
    resource_type,
    actor_user_id=None,
    actor_role="anonymous",
    resource_id=None,
    outcome="success",
):
    """Insert an audit event within the caller's transaction."""

    if action not in AUDIT_ACTIONS:
        raise ValueError("Invalid audit action")

    if actor_role not in AUDIT_ROLES:
        raise ValueError("Invalid audit actor role")

    if outcome not in AUDIT_OUTCOMES:
        raise ValueError("Invalid audit outcome")

    if resource_type not in AUDIT_RESOURCES:
        raise ValueError("Invalid audit resource type")

    for value in (actor_user_id, resource_id):
        if value is not None and (
            type(value) is not int or value < 1
        ):
            raise ValueError("Invalid audit identifier")

    query = """
        INSERT INTO audit_logs (
            actor_user_id,
            actor_role,
            action,
            resource_type,
            resource_id,
            outcome,
            details
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """

    if USE_POSTGRES:
        query = query.replace("?", "%s")

    connection.execute(query, (
        actor_user_id,
        actor_role,
        action,
        resource_type,
        resource_id,
        outcome,
        AUDIT_DETAILS[action],
    ))
