import { initAuth, onSessionChange } from "./auth.js";
import { initMember } from "./member.js";
import { initTribute } from "./tribute.js";

initMember();
initTribute();
initAuth();

// ==================================================
// MITGLIEDERBEREICH ERST BEI BEDARF LADEN
// Die Unterseiten (Karten, Skills, Simulator …) machen den größten Teil des Codes aus,
// werden aber nur nach dem Login gebraucht. Besucher der Startseite laden sie deshalb nicht.
// ==================================================

let viewsStarted = false;

function loadViews(): void {
    if (viewsStarted) {
        return;
    }

    viewsStarted = true;

    void import("./views.js").then((views) => views.initViews());
}

// Supabase merkt sich eine Anmeldung im Browser. Gibt es eine, laden wir den Mitgliederbereich
// sofort, parallel zur Sitzungsprüfung, damit Mitglieder nicht länger warten als früher.
function hasStoredSession(): boolean {
    try {
        return Object.keys(window.localStorage).some((key) => key.startsWith("sb-") && key.endsWith("-auth-token"));
    } catch {
        return false;
    }
}

if (hasStoredSession()) {
    loadViews();
}

onSessionChange((session) => {
    if (session) {
        loadViews();
    }
});

// =========================
// MOBILE NAVIGATION
// =========================

const menuButton = document.querySelector<HTMLButtonElement>(
".menu-button"
);

const navElement = document.querySelector<HTMLElement>(
".main-navigation"
);

const navigationLinks = document.querySelectorAll<HTMLAnchorElement>(
".nav-link"
);

if (menuButton && navElement) {

menuButton.addEventListener("click", () => {
    const isOpen = navElement.classList.toggle("is-open");

    menuButton.setAttribute("aria-expanded", String(isOpen));
    menuButton.setAttribute(
    "aria-label",
    isOpen ? "Menü schließen" : "Menü öffnen"
    );
});


navigationLinks.forEach((link) => {
    link.addEventListener("click", () => {
    navElement.classList.remove("is-open");

    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-label", "Menü öffnen");
    });
});
}