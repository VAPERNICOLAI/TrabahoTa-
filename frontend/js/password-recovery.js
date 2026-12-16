"use strict";

const API_BASE = (
    ["localhost", "127.0.0.1"].includes(window.location.hostname)
        ? "http://127.0.0.1:5000"
        : ""
) + "/api/auth/password-reset";

const $ = id => document.getElementById(id);

const requestForm = $("request-form");
const resetForm = $("reset-form");
const requestButton = $("request-button");
const resetButton = $("reset-button");
const resendButton = $("resend-button");

let challengeId = null;
let recoveryEmail = "";
let busy = false;
let cooldownUntil = 0;
let timer;

function notify(message, type = "success") {
    const element = $("recovery-message");
    element.textContent = message;
    element.className = type;
}

function updateButtons() {
    const remaining = Math.max(
        0,
        Math.ceil((cooldownUntil - Date.now()) / 1000)
    );

    requestButton.disabled = busy;
    resetButton.disabled = busy || !challengeId;
    resendButton.disabled = busy || remaining > 0;

    resendButton.textContent = remaining > 0
        ? `Request another code (${remaining}s)`
        : "Request another code";
}

function startCooldown() {
    clearInterval(timer);
    cooldownUntil = Date.now() + 60000;
    updateButtons();

    timer = setInterval(() => {
        updateButtons();
        if (Date.now() >= cooldownUntil) {
            clearInterval(timer);
        }
    }, 1000);
}

async function apiRequest(endpoint, payload) {
    const response = await fetch(API_BASE + endpoint, {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            result.error || result.message || "Request failed."
        );
    }

    return result;
}

async function requestCode() {
    if (busy) return;

    busy = true;
    updateButtons();

    try {
        const result = await apiRequest("/request", {
            email: recoveryEmail
        });

        if (!result.challenge_id) {
            throw new Error("Unable to start password recovery.");
        }

        challengeId = result.challenge_id;

        requestForm.hidden = true;
        resetForm.hidden = false;

        $("reset-code").value = "";

        notify(result.message);
        startCooldown();
        $("reset-code").focus();

    } catch (error) {
        notify(error.message, "error");
    } finally {
        busy = false;
        updateButtons();
    }
}

requestForm.addEventListener("submit", async event => {
    event.preventDefault();
    recoveryEmail = $("email").value.trim();
    await requestCode();
});

resendButton.addEventListener("click", async () => {
    if (busy || Date.now() < cooldownUntil) return;

    startCooldown();
    await requestCode();
});

resetForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (busy || !challengeId) return;

    const password = $("new-password").value;
    const confirmation = $("confirm-password").value;
    const code = $("reset-code").value.trim();

    if (!/^[0-9]{6}$/.test(code)) {
        notify("Enter a valid six-digit code.", "error");
        return;
    }

    if (password.length < 8 || password.length > 128) {
        notify("Use between 8 and 128 characters.", "error");
        return;
    }

    if (password !== confirmation) {
        notify("Passwords do not match.", "error");
        return;
    }

    busy = true;
    updateButtons();

    try {
        const result = await apiRequest("/confirm", {
            challenge_id: challengeId,
            code: code,
            password: password,
            password_confirmation: confirmation
        });

        challengeId = null;
        recoveryEmail = "";

        clearInterval(timer);
        resetForm.reset();
        resetForm.hidden = true;

        notify(result.message || "Password reset successful.");

    } catch (error) {
        notify(error.message, "error");
    } finally {
        busy = false;
        updateButtons();
    }
});

updateButtons();
