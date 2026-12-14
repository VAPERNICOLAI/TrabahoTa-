document.addEventListener("DOMContentLoaded", () => {
    const API = (
        ["localhost", "127.0.0.1"].includes(location.hostname)
        ? "http://127.0.0.1:5000"
        : ""
    ) + "/api/notifications";

    const welcome = document.getElementById("welcome-message");
    if (!welcome) return;

    const style = document.createElement("style");

    style.textContent = `
        .nt-bell {
            position: relative;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 44px;
            height: 44px;
            border: 1px solid #dbe3ed;
            border-radius: 12px;
            background: #ffffff;
            color: #17365d;
            cursor: pointer;
            transition: background .2s, transform .2s;
        }

        .nt-bell:hover {
            background: #eef3fa;
            transform: translateY(-1px);
        }

        .nt-badge {
            position: absolute;
            top: -5px;
            right: -5px;
            min-width: 19px;
            height: 19px;
            padding: 0 4px;
            border: 2px solid white;
            border-radius: 20px;
            background: #dc2626;
            color: white;
            font-size: 10px;
            font-weight: 700;
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .nt-popup {
            position: fixed;
            width: min(390px, calc(100vw - 24px));
            background: #ffffff;
            color: #172b4d;
            border: 1px solid #e2e8f0;
            border-radius: 16px;
            box-shadow: 0 16px 48px rgba(15,23,42,.18);
            z-index: 9999;
            overflow: hidden;
            box-sizing: border-box;
            animation: nt-open .18s ease-out;
        }

        .nt-popup[hidden], .nt-badge[hidden] {
            display: none !important;
        }

        @keyframes nt-open {
            from { opacity: 0; transform: translateY(-8px); }
            to { opacity: 1; transform: translateY(0); }
        }

        .nt-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 18px;
            border-bottom: 1px solid #e2e8f0;
        }

        .nt-header strong {
            font-size: 18px;
        }

        .nt-close {
            border: none;
            background: transparent;
            color: #64748b;
            font-size: 23px;
            cursor: pointer;
            width: 32px;
            height: 32px;
        }

        .nt-toolbar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 8px;
            padding: 12px 18px;
            background: #f8fafc;
            font-size: 12px;
            color: #64748b;
        }

        .nt-action {
            border: none;
            background: transparent;
            color: #2563eb;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            padding: 5px;
        }

        .nt-action:disabled {
            opacity: .5;
            cursor: default;
        }

        .nt-list {
            max-height: min(390px, 45vh);
            overflow-y: auto;
        }

        .nt-item {
            display: flex;
            align-items: flex-start;
            gap: 12px;
            padding: 16px;
            border-bottom: 1px solid #eef2f7;
        }

        .nt-item.unread {
            background: #eff6ff;
        }

        .nt-event-icon {
            flex-shrink: 0;
            width: 38px;
            height: 38px;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 50%;
            font-size: 18px;
        }

        .nt-content {
            flex: 1;
            min-width: 0;
        }

        .nt-title {
            font-size: 13px;
            font-weight: 700;
            color: #172b4d;
        }

        .nt-message {
            font-size: 12px;
            color: #475569;
            line-height: 1.5;
            margin: 5px 0;
            overflow-wrap: anywhere;
        }

        .nt-time {
            font-size: 10px;
            color: #64748b;
        }

        .nt-dot {
            width: 8px;
            height: 8px;
            flex-shrink: 0;
            margin-top: 6px;
            border-radius: 50%;
            background: #2563eb;
        }

        .nt-empty {
            text-align: center;
            padding: 35px 20px;
            color: #64748b;
            font-size: 13px;
        }

        .nt-footer {
            padding: 12px;
            text-align: center;
            font-size: 10px;
            color: #94a3b8;
        }

        @media (prefers-reduced-motion: reduce) {
            .nt-popup, .nt-bell {
                animation: none;
                transition: none;
            }
        }
    `;

    document.head.append(style);

    const bell = document.createElement("button");
    bell.type = "button";
    bell.className = "nt-bell";
    bell.setAttribute("aria-label", "Notifications");
    bell.setAttribute("aria-expanded", "false");
    bell.setAttribute("aria-controls", "nt-popup");

    bell.innerHTML = `
        <svg width="24" height="24" viewBox="0 0 24 24"
             fill="none" stroke="currentColor"
             stroke-width="1.8" stroke-linecap="round"
             stroke-linejoin="round" aria-hidden="true">
            <path d="M18 8a6 6 0 0 0-12 0
                     c0 7-3 7-3 9h18c0-2-3-2-3-9"/>
            <path d="M10 21h4"/>
        </svg>
        <span class="nt-badge" hidden>0</span>
    `;

    const badge = bell.querySelector(".nt-badge");

    const popup = document.createElement("section");
    popup.id = "nt-popup";
    popup.className = "nt-popup";
    popup.hidden = true;
    popup.setAttribute("aria-label", "Notifications");

    popup.innerHTML = `
        <div class="nt-header">
            <strong>Notifications</strong>
            <button type="button" class="nt-close"
                    aria-label="Close notifications">×</button>
        </div>
        <div class="nt-toolbar">
            <span class="nt-count" aria-live="polite">
                Notifications
            </span>
            <button type="button" class="nt-action nt-read-all">
                Mark all as read
            </button>
        </div>
        <div class="nt-list"></div>
        <div class="nt-footer">
            TrabahoTa! · Notification Center
        </div>
    `;

    welcome.insertAdjacentElement("afterend", bell);
    document.body.append(popup);

    const list = popup.querySelector(".nt-list");
    const count = popup.querySelector(".nt-count");
    const markAll = popup.querySelector(".nt-read-all");
    const close = popup.querySelector(".nt-close");

    const icons = {
        new_application: ["✉", "#dbeafe", "#2563eb"],
        application_status: ["✓", "#dcfce7", "#15803d"],
        application_withdrawn: ["↩", "#fee2e2", "#dc2626"],
        student_verification: ["✓", "#ede9fe", "#7c3aed"],
        company_approval: ["✓", "#dcfce7", "#15803d"]
    };

    async function api(path = "", method = "GET") {
        const response = await fetch(API + path, {
            method,
            credentials: "include",
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("Unable to access notifications.");
        }

        return response.json();
    }

    function showCount(total) {
        badge.hidden = total === 0;
        badge.textContent = total > 99 ? "99+" : total;
        count.textContent = `${total} unread notification${total === 1 ? "" : "s"}`;
        bell.setAttribute("aria-label", `Notifications, ${total} unread`);
        markAll.disabled = total === 0;
    }

    async function updateCount() {
        try {
            const result = await api("/unread-count");
            showCount(result.unread_count);
        } catch {
            count.textContent = "Unable to refresh count";
        }
    }

    function emptyMessage(message) {
        list.replaceChildren();

        const element = document.createElement("div");
        element.className = "nt-empty";
        element.textContent = message;

        list.append(element);
    }

    async function loadNotifications() {
        try {
            const result = await api();
            list.replaceChildren();

            if (!result.notifications.length) {
                emptyMessage("You're all caught up!");
                return;
            }

            for (const item of result.notifications) {
                const unread = !Number(item.is_read);

                const row = document.createElement("div");
                row.className = unread
                    ? "nt-item unread"
                    : "nt-item";

                const icon = document.createElement("span");
                icon.className = "nt-event-icon";

                let design = icons[item.notification_type]
                    || ["•", "#f1f5f9", "#475569"];

                if (item.notification_type === "application_status") {
                    if (/rejected/i.test(item.message)) {
                        design = ["×", "#fee2e2", "#dc2626"];
                    } else if (/interview/i.test(item.message)) {
                        design = ["◷", "#dbeafe", "#2563eb"];
                    } else if (/under review/i.test(item.message)) {
                        design = ["◷", "#fef3c7", "#b45309"];
                    }
                }

                if (/revoked/i.test(item.message)) {
                    design = ["!", "#fee2e2", "#dc2626"];
                }

                icon.textContent = design[0];
                icon.style.background = design[1];
                icon.style.color = design[2];

                const content = document.createElement("div");
                content.className = "nt-content";

                const title = document.createElement("div");
                title.className = "nt-title";
                title.textContent = item.title;

                const message = document.createElement("div");
                message.className = "nt-message";
                message.textContent = item.message;

                const time = document.createElement("div");
                time.className = "nt-time";
                time.textContent = item.created_at || "";

                content.append(title, message, time);
                row.append(icon, content);

                if (unread) {
                    const dot = document.createElement("span");
                    dot.className = "nt-dot";
                    row.append(dot);

                    const read = document.createElement("button");
                    read.type = "button";
                    read.className = "nt-action";
                    read.textContent = "Mark as read";

                    read.addEventListener("click", async () => {
                        read.disabled = true;

                        try {
                            await api(`/${item.id}/read`, "PATCH");
                            await loadNotifications();
                            await updateCount();
                        } catch (error) {
                            read.disabled = false;
                            alert(error.message);
                        }
                    });

                    content.append(read);
                }

                list.append(row);
            }
        } catch {
            emptyMessage("Unable to load notifications. Reopen to retry.");
        }
    }

    function positionPopup() {
        const rect = bell.getBoundingClientRect();
        const width = popup.offsetWidth;

        popup.style.left = Math.max(
            12,
            Math.min(rect.right - width, innerWidth - width - 12)
        ) + "px";

        popup.style.top = Math.min(
            rect.bottom + 10,
            Math.max(12, innerHeight - popup.offsetHeight - 12)
        ) + "px";
    }

    function closePopup() {
        popup.hidden = true;
        bell.setAttribute("aria-expanded", "false");
    }

    bell.addEventListener("click", async () => {
        if (!popup.hidden) {
            closePopup();
            return;
        }

        popup.hidden = false;
        bell.setAttribute("aria-expanded", "true");

        emptyMessage("Loading notifications...");
        positionPopup();

        await loadNotifications();
        await updateCount();

        if (!popup.hidden) positionPopup();
    });

    close.addEventListener("click", () => {
        closePopup();
        bell.focus();
    });

    document.addEventListener("click", event => {
        if (!popup.contains(event.target)
            && !bell.contains(event.target)) {
            closePopup();
        }
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !popup.hidden) {
            closePopup();
            bell.focus();
        }
    });

    window.addEventListener("resize", () => {
        if (!popup.hidden) positionPopup();
    });

    markAll.addEventListener("click", async () => {
        markAll.disabled = true;

        try {
            await api("/read-all", "PATCH");
            await loadNotifications();
            await updateCount();
        } catch (error) {
            markAll.disabled = false;
            alert(error.message);
        }
    });

    updateCount();

    setInterval(async () => {
        if (document.hidden) return;

        await updateCount();

        if (!popup.hidden && !popup.contains(document.activeElement)) {
            await loadNotifications();
            positionPopup();
        }
    }, 30000);
});
