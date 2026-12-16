(() => {
    "use strict";

    const el = id => document.getElementById(id);

    const actions = {
        LOGIN_SUCCESS: "Successful Login",
        LOGIN_FAILED: "Failed Login",
        LOGOUT: "Logout",
        REGISTER: "Account Registration",
        STUDENT_VERIFICATION: "Student Verification",
        COMPANY_APPROVAL: "Company Approval",
        OPPORTUNITY_CREATE: "Opportunity Created",
        OPPORTUNITY_UPDATE: "Opportunity Updated",
        OPPORTUNITY_ARCHIVE: "Opportunity Archived",
        COMPANY_ARCHIVE: "Company Archived",
        APPLICATION_SUBMIT: "Application Submitted",
        APPLICATION_STATUS_UPDATE: "Application Status Updated",
        APPLICATION_WITHDRAW: "Application Withdrawn",
        PROFILE_UPDATE: "Profile Updated",
        RESUME_UPLOAD: "Resume Uploaded",
        RESUME_DELETE: "Resume Deleted",
        PROFILE_IMAGE_UPLOAD: "Profile Picture Uploaded",
        PROFILE_IMAGE_DELETE: "Profile Picture Removed",
        COMPANY_LOGO_UPLOAD: "Company Logo Uploaded",
        COMPANY_LOGO_DELETE: "Company Logo Removed",
        ACCESS_DENIED: "Access Denied",
        OTP_ISSUED: "Verification Code Issued",
        OTP_VERIFIED: "OTP Verification Successful",
        OTP_FAILED: "OTP Verification Failed",
        OTP_DELIVERY_FAILED: "OTP Email Delivery Failed",
        EMAIL_VERIFIED: "Email Address Verified",
        PASSWORD_RESET: "Password Reset Successful"
    };

    let page = 1;
    let version = 0;
    let controller = null;
    let searchTimer = null;
    let busy = false;
    let initialized = false;

    const limit = 25;

    function visible() {
        return !document.hidden &&
            !el("admin-app").hidden &&
            !el("audit-page").hidden;
    }

    function formatTime(value) {
        if (!value) return "—";

        let raw = String(value).replace(" ", "T");

        if (!/(Z|[+-]\d{2}:\d{2})$/i.test(raw)) {
            raw += "Z";
        }

        const date = new Date(raw);

        if (Number.isNaN(date.getTime())) return "—";

        return new Intl.DateTimeFormat("en-PH", {
            timeZone: "Asia/Manila",
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
            second: "2-digit",
            hour12: true
        }).format(date);
    }

    function message(text, error = false) {
        const node = el("audit-message");

        node.textContent = text;
        node.hidden = !text;
        node.className = error ? "audit-error" : "";
    }

    function empty(text) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 8;
        cell.className = "empty-state";
        cell.textContent = text;

        row.appendChild(cell);
        el("audit-body").replaceChildren(row);
    }

    function render(logs) {
        el("audit-body").replaceChildren();

        if (!logs.length) {
            empty("No matching activity records.");
            return;
        }

        for (const log of logs) {
            const row = document.createElement("tr");

            createCell(row, log.id);
            createCell(row, formatTime(log.created_at));

            const actor = document.createElement("td");

            const name = document.createElement("span");
            name.className = "audit-actor-name";
            name.textContent = log.actor_name ||
                (log.actor_user_id
                    ? "Historical account"
                    : log.actor_role === "system"
                        ? "System"
                        : "Anonymous");

            const id = document.createElement("span");
            id.className = "audit-actor-id";
            id.textContent = log.actor_user_id
                ? "User #" + log.actor_user_id
                : "No account ID";

            actor.append(name, id);
            row.appendChild(actor);

            createCell(row, log.actor_role);

            const activity = createCell(
                row,
                actions[log.action] || log.action
            );

            activity.className = "audit-event-label";

            createCell(
                row,
                log.resource_type +
                (log.resource_id != null
                    ? " #" + log.resource_id
                    : "")
            );

            createStatus(row, log.outcome);
            createCell(row, log.details);

            el("audit-body").appendChild(row);
        }
    }

    function query() {
        return new URLSearchParams({
            page: String(page),
            limit: String(limit),
            search: el("audit-search").value.trim(),
            role: el("audit-role").value,
            action: el("audit-action").value,
            outcome: el("audit-outcome").value
        });
    }

    async function load() {
        if (!visible()) return;

        const current = ++version;

        if (controller) controller.abort();
        controller = new AbortController();

        const signal = controller.signal;

        busy = true;

        el("audit-refresh").disabled = true;
        el("audit-previous").disabled = true;
        el("audit-next").disabled = true;

        message("Refreshing activity records...");

        try {
            const result = await apiRequest(
                "/admin/audit-logs?" + query().toString(),
                { signal, cache: "no-store" }
            );

            if (current !== version || !visible()) return;

            const p = result.pagination;

            if (page > Math.max(1, p.total_pages)) {
                page = Math.max(1, p.total_pages);
                return load();
            }

            render(result.logs);

            const start = result.logs.length
                ? (page - 1) * limit + 1
                : 0;

            const end = result.logs.length
                ? start + result.logs.length - 1
                : 0;

            el("audit-record-count").textContent =
                `Showing ${start}–${end} of ${p.total} records`;

            el("audit-page-number").textContent =
                `Page ${page} of ${Math.max(1, p.total_pages)}`;

            el("audit-previous").disabled = !p.has_previous;
            el("audit-next").disabled = !p.has_next;

            el("audit-last-refresh").textContent =
                "Last refreshed: " +
                formatTime(new Date().toISOString());

            message("");

            // Retrieve global statistics, not just current-page totals.
            const filters = [
                ["audit-total", ""],
                ["audit-login-success", "LOGIN_SUCCESS"],
                ["audit-login-failed", "LOGIN_FAILED"],
                ["audit-access-denied", "ACCESS_DENIED"]
            ];

            const results = await Promise.allSettled(
                filters.map(async ([id, action]) => {
                    const params = new URLSearchParams({
                        limit: "1",
                        action
                    });

                    const data = await apiRequest(
                        "/admin/audit-logs?" + params,
                        { signal, cache: "no-store" }
                    );

                    return [id, data.pagination.total];
                })
            );

            if (current !== version || !visible()) return;

            results.forEach((result, index) => {
                if (result.status === "fulfilled") {
                    const [id, total] = result.value;
                    el(id).textContent = total.toLocaleString();
                } else {
                    el(filters[index][0]).textContent = "—";
                }
            });

        } catch (error) {
            if (
                current !== version ||
                error.name === "AbortError" ||
                !visible()
            ) return;

            empty("Unable to retrieve audit records.");
            message(error.message, true);

            el("audit-record-count").textContent =
                "Records unavailable";

        } finally {
            if (current === version) {
                busy = false;
                el("audit-refresh").disabled = false;
            }
        }
    }

    function resetAndLoad() {
        page = 1;
        clearTimeout(searchTimer);
        load();
    }

    function stop() {
        version++;
        if (controller) controller.abort();
        clearTimeout(searchTimer);
        busy = false;
    }

    function initialize() {
        if (initialized) return;
        initialized = true;

        Object.entries(actions).forEach(([value, label]) => {
            const option = document.createElement("option");

            option.value = value;
            option.textContent = label;

            el("audit-action").appendChild(option);
        });

        el("audit-search").addEventListener("input", () => {
            clearTimeout(searchTimer);

            searchTimer = setTimeout(resetAndLoad, 350);
        });

        ["audit-role", "audit-action", "audit-outcome"]
            .forEach(id => {
                el(id).addEventListener("change", resetAndLoad);
            });

        el("audit-refresh").addEventListener("click", load);

        el("audit-reset").addEventListener("click", () => {
            [
                "audit-search",
                "audit-role",
                "audit-action",
                "audit-outcome"
            ].forEach(id => el(id).value = "");

            resetAndLoad();
        });

        el("audit-previous").addEventListener("click", () => {
            if (page > 1) {
                page--;
                load();
            }
        });

        el("audit-next").addEventListener("click", () => {
            page++;
            load();
        });

        setInterval(() => {
            if (
                visible() &&
                !busy &&
                el("audit-auto-refresh").checked
            ) load();
        }, 30000);

        document.addEventListener("visibilitychange", () => {
            if (document.hidden) {
                stop();
            } else if (visible()) {
                load();
            }
        });

        window.addEventListener("pagehide", stop);
    }

    window.AdminAudit = {
        open() {
            initialize();
            return load();
        },
        stop
    };
})();
