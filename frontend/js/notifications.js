document.addEventListener("DOMContentLoaded", () => {
    const API = (
        ["localhost", "127.0.0.1"].includes(location.hostname)
        ? "http://127.0.0.1:5000"
        : ""
    ) + "/api/notifications";

    const welcome = document.getElementById("welcome-message");

    if (!welcome) return;

    const panel = document.createElement("section");
    panel.className = "panel";
    panel.style.margin = "16px 0";
    panel.hidden = true;

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "btn";
    toggle.textContent = "Notifications (0)";

    const markAll = document.createElement("button");
    markAll.type = "button";
    markAll.className = "btn";
    markAll.textContent = "Mark all as read";

    const list = document.createElement("div");

    panel.append(markAll, list);
    welcome.insertAdjacentElement("afterend", toggle);
    toggle.insertAdjacentElement("afterend", panel);

    async function api(path = "", method = "GET") {
        const response = await fetch(API + path, {
            method,
            credentials: "include",
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("Notification request failed.");
        }

        return response.json();
    }

    async function updateCount() {
        try {
            const result = await api("/unread-count");
            toggle.textContent =
                `Notifications (${result.unread_count})`;
        } catch {
            toggle.textContent = "Notifications";
        }
    }

    async function loadNotifications() {
        list.textContent = "Loading...";

        try {
            const result = await api();

            list.replaceChildren();

            if (!result.notifications.length) {
                list.textContent = "No notifications yet.";
                return;
            }

            for (const item of result.notifications) {
                const row = document.createElement("div");
                row.style.padding = "12px 0";
                row.style.borderBottom = "1px solid #ddd";

                const title = document.createElement("strong");
                title.textContent = item.title;

                const message = document.createElement("p");
                message.textContent = item.message;

                const time = document.createElement("small");
                time.textContent = item.created_at || "";

                row.append(title, message, time);

                if (!Number(item.is_read)) {
                    const read = document.createElement("button");
                    read.type = "button";
                    read.textContent = "Mark as read";
                    read.style.marginLeft = "12px";

                    read.addEventListener("click", async () => {
                        try {
                            await api(`/${item.id}/read`, "PATCH");
                            await loadNotifications();
                            await updateCount();
                        } catch (error) {
                            alert(error.message);
                        }
                    });

                    row.append(read);
                }

                list.append(row);
            }

        } catch (error) {
            list.textContent = error.message;
        }
    }

    toggle.addEventListener("click", async () => {
        panel.hidden = !panel.hidden;

        if (!panel.hidden) {
            await loadNotifications();
        }

        await updateCount();
    });

    markAll.addEventListener("click", async () => {
        try {
            await api("/read-all", "PATCH");
            await loadNotifications();
            await updateCount();
        } catch (error) {
            alert(error.message);
        }
    });

    updateCount();
    setInterval(updateCount, 30000);
});
