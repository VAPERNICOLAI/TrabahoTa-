const API = (
    ["localhost", "127.0.0.1"].includes(location.hostname)
        ? "http://127.0.0.1:5000"
        : ""
) + "/api/auth/otp";

const storageKey = "trabahota_otp_challenge";

const form = document.getElementById("otp-form");
const codeInput = document.getElementById("otp-code");
const verifyButton = document.getElementById("verify-button");
const resendButton = document.getElementById("resend-button");
const message = document.getElementById("otp-message");

let challenge = sessionStorage.getItem(storageKey);
let busy = false;
let cooldown = 0;

function notify(text, type) {
    message.textContent = text;
    message.className = type;
}

function updateButtons() {
    verifyButton.disabled = busy || !challenge;
    resendButton.disabled = busy || cooldown > 0 || !challenge;

    resendButton.textContent = cooldown > 0
        ? `Resend code in ${cooldown}s`
        : "Resend verification code";
}

function startCooldown() {
    cooldown = 60;
    updateButtons();
}

setInterval(() => {
    if (cooldown > 0) cooldown--;
    updateButtons();
}, 1000);

async function requestOtp(path, data) {
    const response = await fetch(API + path, {
        method: "POST",
        credentials: "include",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(data)
    });

    const result = await response.json();

    if (result.challenge_id) {
        challenge = result.challenge_id;
        sessionStorage.setItem(storageKey, challenge);
    }

    if (!response.ok) {
        throw new Error(result.error || "Request failed.");
    }

    return result;
}

codeInput.addEventListener("input", () => {
    codeInput.value = codeInput.value
        .replace(/[^0-9]/g, "")
        .slice(0, 6);
});

form.addEventListener("submit", async event => {
    event.preventDefault();

    if (busy || !challenge) return;

    const code = codeInput.value;

    if (!/^[0-9]{6}$/.test(code)) {
        notify("Enter a valid six-digit code.", "error");
        return;
    }

    busy = true;
    updateButtons();

    try {
        const result = await requestOtp("/verify", {
            challenge_id: challenge,
            code
        });

        const pages = {
            student: "student-dashboard.html",
            company: "company-dashboard.html",
            admin: "admin-dashboard.html"
        };

        const page = pages[result.user?.role];

        if (!page) {
            throw new Error("Invalid account role.");
        }

        sessionStorage.removeItem(storageKey);
        codeInput.value = "";

        window.location.replace(page);

    } catch (error) {
        codeInput.value = "";
        notify(error.message, "error");
        codeInput.focus();

    } finally {
        busy = false;
        updateButtons();
    }
});

resendButton.addEventListener("click", async () => {
    if (busy || cooldown > 0 || !challenge) return;

    busy = true;
    updateButtons();

    try {
        await requestOtp("/resend", {});
        codeInput.value = "";
        notify("A new verification code has been sent.", "success");

    } catch (error) {
        notify(error.message, "error");

    } finally {
        busy = false;
        startCooldown();
    }
});

if (!challenge) {
    notify("Please return to login to start verification.", "error");
    updateButtons();
} else {
    startCooldown();
    codeInput.focus();
}
