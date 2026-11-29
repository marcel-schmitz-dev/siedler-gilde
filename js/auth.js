import { supabase } from "./supabase.js";
const sessionListeners = new Set();
export function onSessionChange(listener) {
    sessionListeners.add(listener);
}
// =========================
// PRÜFREGELN
// Jede Regel gibt eine Fehlermeldung zurück oder null, wenn alles passt.
// So gelten für Registrieren, Anmelden und Passwort-Reset dieselben Texte.
// =========================
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72; // mehr verarbeitet Supabase (bcrypt) nicht
const USERNAME_MIN = 3;
const USERNAME_MAX = 20;
function checkEmail(email) {
    if (!email) {
        return "Bitte gib deine E-Mail-Adresse ein.";
    }
    return EMAIL_PATTERN.test(email) ? null : "Bitte gib eine gültige E-Mail-Adresse ein.";
}
function checkNewPassword(password) {
    if (password.length < PASSWORD_MIN) {
        return `Das Passwort braucht mindestens ${PASSWORD_MIN} Zeichen.`;
    }
    return password.length > PASSWORD_MAX ? `Das Passwort darf höchstens ${PASSWORD_MAX} Zeichen haben.` : null;
}
function checkPasswordRepeat(password, repeat) {
    return password === repeat ? null : "Die Passwörter stimmen nicht überein.";
}
// Nur Felder mit Fehler landen im Ergebnis
function collect(rules) {
    const errors = {};
    rules.forEach(([field, error]) => {
        if (error && !errors[field]) {
            errors[field] = error;
        }
    });
    return errors;
}
export function initAuth() {
    const modal = document.querySelector("#auth-modal");
    const title = document.querySelector("#auth-title");
    const message = document.querySelector("#auth-message");
    const tabsBar = document.querySelector("#auth-tabs");
    const signupForm = document.querySelector("#signup-form");
    const loginForm = document.querySelector("#login-form");
    const forgotForm = document.querySelector("#forgot-form");
    const resetForm = document.querySelector("#reset-form");
    const tabs = document.querySelectorAll(".auth-tab");
    const userName = document.querySelector("#auth-user-name");
    const logoutButton = document.querySelector("#auth-logout");
    if (!modal || !title || !message || !tabsBar || !signupForm || !loginForm || !forgotForm || !resetForm) {
        return;
    }
    const forms = {
        signup: signupForm,
        login: loginForm,
        forgot: forgotForm,
        reset: resetForm,
    };
    const titles = {
        signup: "Werde Teil der Gilde",
        login: "Willkommen zurück",
        forgot: "Passwort vergessen?",
        reset: "Neues Passwort festlegen",
    };
    let lastTrigger = null;
    let currentView = "signup";
    // Was die Adresse beim Seitenaufruf enthielt: Die Links aus den Supabase-Mails
    // hängen ihre Angaben als #type=recovery... bzw. #error=... an. Supabase räumt die Adresse
    // nach dem Auslesen wieder auf, deshalb merken wir uns das gleich am Anfang.
    const startHash = window.location.hash;
    const openedByRecoveryLink = /[#&]type=recovery(&|$)/.test(startHash);
    const openedByBrokenLink = /[#&]error_code=/.test(startHash) || /[#&]error=access_denied/.test(startHash);
    let resetShown = false;
    // =========================
    // HILFSFUNKTIONEN
    // =========================
    function showMessage(text, type) {
        message.textContent = text;
        message.className = `auth-message auth-message--${type}`;
    }
    function clearMessage() {
        message.textContent = "";
        message.className = "auth-message";
    }
    function setLoading(form, loading) {
        const button = form.querySelector("button[type='submit']");
        if (!button)
            return;
        button.disabled = loading;
        button.classList.toggle("is-loading", loading);
    }
    function translateError(error) {
        const text = error.message.toLowerCase();
        if (text.includes("invalid login credentials")) {
            return "E-Mail oder Passwort ist falsch.";
        }
        if (text.includes("email not confirmed")) {
            return "Bitte bestätige zuerst deine E-Mail-Adresse (Link im Postfach).";
        }
        if (text.includes("already registered")) {
            return "Diese E-Mail ist bereits registriert. Bitte melde dich an.";
        }
        if (text.includes("database error saving new user")) {
            return "Dieser Spielername ist leider schon vergeben.";
        }
        if (text.includes("password should be at least")) {
            return `Das Passwort ist zu kurz (mindestens ${PASSWORD_MIN} Zeichen).`;
        }
        if (text.includes("different from the old password")) {
            return "Das neue Passwort muss sich vom bisherigen unterscheiden.";
        }
        if (text.includes("weak") || text.includes("easy to guess") || text.includes("pwned")) {
            return "Dieses Passwort ist zu unsicher. Bitte wähle ein anderes.";
        }
        if (text.includes("unable to validate email") || text.includes("invalid format")) {
            return "Bitte gib eine gültige E-Mail-Adresse ein.";
        }
        if (text.includes("rate limit") || text.includes("too many") || text.includes("only request this after")) {
            return "Zu viele Versuche. Bitte warte kurz und versuche es erneut.";
        }
        if (text.includes("failed to fetch") || text.includes("network")) {
            return "Keine Verbindung. Bitte prüfe dein Internet und versuche es erneut.";
        }
        return "Etwas ist schiefgelaufen. Bitte versuche es erneut.";
    }
    // =========================
    // FELDFEHLER
    // Der Text steht direkt unter dem Feld und ist per aria-describedby mit ihm verbunden,
    // damit Screenreader ihn vorlesen. aria-invalid färbt das Feld rot (siehe _auth.scss).
    // =========================
    function errorElement(input, create) {
        const id = `${input.form?.id ?? "form"}-${input.name}-error`;
        const existing = document.getElementById(id);
        if (existing || !create) {
            return existing;
        }
        const element = document.createElement("small");
        element.id = id;
        element.className = "auth-error";
        input.closest("label")?.append(element);
        return element;
    }
    function clearFieldError(input) {
        const element = errorElement(input, false);
        input.removeAttribute("aria-invalid");
        input.removeAttribute("aria-describedby");
        if (element) {
            element.textContent = "";
        }
    }
    function clearFieldErrors(form) {
        form.querySelectorAll("input").forEach(clearFieldError);
    }
    // Zeigt die Fehler an und springt zum ersten betroffenen Feld. Gibt true zurück, wenn es Fehler gab.
    function showFieldErrors(form, errors) {
        clearFieldErrors(form);
        let first = null;
        Object.entries(errors).forEach(([name, text]) => {
            const input = form.querySelector(`input[name="${name}"]`);
            if (!input) {
                return;
            }
            const element = errorElement(input, true);
            if (element) {
                element.textContent = text;
                input.setAttribute("aria-describedby", element.id);
            }
            input.setAttribute("aria-invalid", "true");
            first = first ?? input;
        });
        first?.focus();
        return first !== null;
    }
    // Sobald jemand ein Feld ändert, verschwindet dessen Fehler
    Object.values(forms).forEach((form) => {
        form.addEventListener("input", (event) => {
            const input = event.target;
            if (input.matches("input")) {
                clearFieldError(input);
            }
        });
    });
    // =========================
    // PASSWORT ANZEIGEN (Auge-Symbol)
    // Jedes Passwortfeld bekommt einen Knopf, der zwischen Punkten und Klartext wechselt.
    // Das wird hier per Script ergänzt, damit die HTML-Teile unverändert bleiben.
    // =========================
    const ICON_SHOW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    const ICON_HIDE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.9 17.9A10.9 10.9 0 0 1 12 19C5 19 1 12 1 12a18.5 18.5 0 0 1 5.1-5.9M9.9 5.1A9.7 9.7 0 0 1 12 5c7 0 11 7 11 7a18.6 18.6 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2"/><path d="M1 1l22 22"/></svg>';
    function setPasswordVisible(input, button, visible) {
        input.type = visible ? "text" : "password";
        button.innerHTML = visible ? ICON_HIDE : ICON_SHOW;
        button.setAttribute("aria-pressed", String(visible));
        button.setAttribute("aria-label", visible ? "Passwort verbergen" : "Passwort anzeigen");
    }
    modal.querySelectorAll('input[type="password"]').forEach((input) => {
        const wrapper = document.createElement("div");
        const button = document.createElement("button");
        wrapper.className = "auth-password";
        button.type = "button";
        button.className = "auth-password__toggle";
        input.before(wrapper);
        wrapper.append(input, button);
        setPasswordVisible(input, button, false);
        button.addEventListener("click", () => setPasswordVisible(input, button, input.type === "password"));
    });
    // Beim Wechseln der Ansicht und beim Schließen sind alle Passwörter wieder verdeckt
    function hidePasswords() {
        modal.querySelectorAll(".auth-password").forEach((wrapper) => {
            const input = wrapper.querySelector("input");
            const button = wrapper.querySelector("button");
            if (input && button) {
                setPasswordVisible(input, button, false);
            }
        });
    }
    // =========================
    // MODAL ÖFFNEN / SCHLIESSEN
    // =========================
    function switchView(view) {
        currentView = view;
        hidePasswords();
        Object.keys(forms).forEach((name) => {
            forms[name].hidden = name !== view;
            clearFieldErrors(forms[name]);
        });
        title.textContent = titles[view];
        // Die Reiter gibt es nur für Registrieren/Anmelden, nicht beim Passwort-Ablauf
        const showTabs = view === "signup" || view === "login";
        tabsBar.hidden = !showTabs;
        tabs.forEach((tab) => {
            const active = tab.dataset.authView === view;
            tab.classList.toggle("is-active", active);
            tab.setAttribute("aria-selected", String(active));
        });
        clearMessage();
    }
    function focusFirstField(view) {
        forms[view].querySelector("input")?.focus();
    }
    function openModal(view, trigger) {
        lastTrigger = trigger;
        switchView(view);
        modal.hidden = false;
        document.body.classList.add("auth-open");
        focusFirstField(view);
    }
    function closeModal() {
        hidePasswords();
        modal.hidden = true;
        document.body.classList.remove("auth-open");
        lastTrigger?.focus();
    }
    document.querySelectorAll("[data-auth-open]").forEach((element) => {
        element.addEventListener("click", (event) => {
            event.preventDefault();
            const view = element.dataset.authOpen === "login" ? "login" : "signup";
            openModal(view, element);
        });
    });
    modal.querySelectorAll("[data-auth-close]").forEach((element) => {
        element.addEventListener("click", closeModal);
    });
    tabs.forEach((tab) => {
        tab.addEventListener("click", () => {
            switchView(tab.dataset.authView === "login" ? "login" : "signup");
        });
    });
    // "Passwort vergessen?" und "Zurück zur Anmeldung"
    modal.querySelectorAll("[data-auth-switch]").forEach((element) => {
        element.addEventListener("click", () => {
            const target = element.dataset.authSwitch === "forgot" ? "forgot" : "login";
            const typedEmail = forms[currentView].querySelector("input[name='email']")?.value ?? "";
            switchView(target);
            // Die schon eingetippte E-Mail-Adresse mitnehmen
            const targetEmail = forms[target].querySelector("input[name='email']");
            if (targetEmail && typedEmail && !targetEmail.value) {
                targetEmail.value = typedEmail;
            }
            focusFirstField(target);
        });
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !modal.hidden) {
            closeModal();
        }
    });
    // =========================
    // REGISTRIEREN
    // =========================
    signupForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearMessage();
        const data = new FormData(signupForm);
        const username = String(data.get("username") ?? "").trim();
        const email = String(data.get("email") ?? "").trim();
        const password = String(data.get("password") ?? "");
        const passwordRepeat = String(data.get("passwordRepeat") ?? "");
        const ageConfirmed = data.get("ageConfirm") === "on";
        const errors = collect([
            [
                "username",
                username.length < USERNAME_MIN || username.length > USERNAME_MAX
                    ? `Der Spielername braucht ${USERNAME_MIN} bis ${USERNAME_MAX} Zeichen.`
                    : null,
            ],
            ["email", checkEmail(email)],
            ["password", checkNewPassword(password)],
            ["passwordRepeat", checkPasswordRepeat(password, passwordRepeat)],
            ["ageConfirm", ageConfirmed ? null : "Die Registrierung ist ab 16 Jahren möglich. Bitte bestätige dein Alter."],
        ]);
        if (showFieldErrors(signupForm, errors)) {
            return;
        }
        setLoading(signupForm, true);
        const { data: result, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: { username, age_confirmed_at: new Date().toISOString() },
                emailRedirectTo: window.location.origin + window.location.pathname,
            },
        });
        setLoading(signupForm, false);
        if (error) {
            showMessage(translateError(error), "error");
            return;
        }
        // Bereits registrierte E-Mail: Supabase meldet dann keine Identities zurück
        if (result.user && result.user.identities?.length === 0) {
            showMessage("Diese E-Mail ist bereits registriert. Bitte melde dich an.", "error");
            return;
        }
        signupForm.reset();
        if (result.session) {
            showMessage("Willkommen bei den Gründern von Goldenau!", "success");
            window.setTimeout(closeModal, 1200);
        }
        else {
            showMessage("Fast geschafft! Wir haben dir eine E-Mail geschickt. Bestätige sie, dann kannst du dich anmelden.", "success");
        }
    });
    // =========================
    // ANMELDEN
    // =========================
    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearMessage();
        const data = new FormData(loginForm);
        const email = String(data.get("email") ?? "").trim();
        const password = String(data.get("password") ?? "");
        // Beim Anmelden prüfen wir nur, ob etwas drinsteht. Wie ein Passwort aufgebaut sein muss,
        // gilt nur beim Festlegen, sonst könnten Altkonten mit kürzerem Passwort sich nicht mehr anmelden.
        const errors = collect([
            ["email", checkEmail(email)],
            ["password", password ? null : "Bitte gib dein Passwort ein."],
        ]);
        if (showFieldErrors(loginForm, errors)) {
            return;
        }
        setLoading(loginForm, true);
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        setLoading(loginForm, false);
        if (error) {
            showMessage(translateError(error), "error");
            return;
        }
        loginForm.reset();
        closeModal();
    });
    // =========================
    // PASSWORT VERGESSEN
    // Schickt die E-Mail mit dem Link. Die Meldung ist absichtlich immer gleich, egal ob es das Konto gibt,
    // so kann niemand durch Ausprobieren herausfinden, wer Mitglied ist.
    // Supabase erlaubt pro Adresse nur etwa eine Mail pro Minute, deshalb die kurze Sperre danach.
    // =========================
    const RESEND_SECONDS = 60;
    const forgotButton = forgotForm.querySelector("button[type='submit']");
    const forgotLabel = forgotForm.querySelector(".auth-submit__text");
    let resendTimer;
    function startResendCooldown() {
        let left = RESEND_SECONDS;
        if (!forgotButton || !forgotLabel) {
            return;
        }
        forgotButton.disabled = true;
        forgotLabel.textContent = `Erneut senden in ${left} s`;
        window.clearInterval(resendTimer);
        resendTimer = window.setInterval(() => {
            left -= 1;
            if (left <= 0) {
                window.clearInterval(resendTimer);
                forgotButton.disabled = false;
                forgotLabel.textContent = "Link senden";
                return;
            }
            forgotLabel.textContent = `Erneut senden in ${left} s`;
        }, 1000);
    }
    forgotForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearMessage();
        const email = String(new FormData(forgotForm).get("email") ?? "").trim();
        if (showFieldErrors(forgotForm, collect([["email", checkEmail(email)]]))) {
            return;
        }
        setLoading(forgotForm, true);
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: window.location.origin + window.location.pathname,
        });
        setLoading(forgotForm, false);
        // Nur Fehler, die nichts über das Konto verraten, werden gemeldet (Limit, Netzwerk)
        if (error) {
            showMessage(translateError(error), "error");
            return;
        }
        showMessage("Wenn diese Adresse bei uns registriert ist, kommt gleich eine E-Mail mit einem Link. Schau bitte auch im Spam-Ordner nach.", "success");
        startResendCooldown();
    });
    // =========================
    // NEUES PASSWORT FESTLEGEN
    // Erscheint, wenn jemand über den Link aus der E-Mail auf die Seite kommt.
    // =========================
    function showResetView() {
        if (resetShown) {
            return;
        }
        resetShown = true;
        openModal("reset", null);
    }
    resetForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearMessage();
        const data = new FormData(resetForm);
        const password = String(data.get("password") ?? "");
        const passwordRepeat = String(data.get("passwordRepeat") ?? "");
        const errors = collect([
            ["password", checkNewPassword(password)],
            ["passwordRepeat", checkPasswordRepeat(password, passwordRepeat)],
        ]);
        if (showFieldErrors(resetForm, errors)) {
            return;
        }
        setLoading(resetForm, true);
        const { error } = await supabase.auth.updateUser({ password });
        setLoading(resetForm, false);
        if (error) {
            // Ohne gültigen Link gibt es keine Sitzung: dann zurück zum Anfordern
            if (error.message.toLowerCase().includes("session")) {
                resetShown = false;
                switchView("forgot");
                showMessage("Der Link ist abgelaufen. Bitte fordere einen neuen an.", "error");
                return;
            }
            showMessage(translateError(error), "error");
            return;
        }
        resetForm.reset();
        showMessage("Dein Passwort wurde geändert. Du bist jetzt angemeldet.", "success");
        window.setTimeout(closeModal, 1800);
    });
    // Link aus der E-Mail war abgelaufen oder schon benutzt
    if (openedByBrokenLink) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
        openModal("forgot", null);
        showMessage("Der Link ist abgelaufen oder wurde schon benutzt. Wenn du dein Passwort zurücksetzen wolltest, fordere hier einen neuen Link an.", "error");
    }
    // =========================
    // ABMELDEN
    // =========================
    logoutButton?.addEventListener("click", async () => {
        await supabase.auth.signOut();
    });
    // =========================
    // LOGIN-STATUS IM HEADER
    // =========================
    function updateUi(session) {
        const loggedIn = session !== null;
        document.body.classList.toggle("is-authenticated", loggedIn);
        if (userName) {
            const meta = session?.user.user_metadata;
            userName.textContent = meta?.username ?? session?.user.email ?? "";
        }
        sessionListeners.forEach((listener) => listener(session));
    }
    supabase.auth.onAuthStateChange((event, session) => {
        // Supabase meldet PASSWORD_RECOVERY, sobald der Link aus der E-Mail ausgewertet wurde
        if (event === "PASSWORD_RECOVERY") {
            showResetView();
        }
        updateUi(session);
    });
    void supabase.auth.getSession().then(({ data }) => {
        // Absicherung: Falls das Ereignis oben verpasst wurde, zeigt die Adresse vom Seitenstart den Weg
        if (openedByRecoveryLink && data.session) {
            showResetView();
        }
        updateUi(data.session);
    });
}
//# sourceMappingURL=auth.js.map