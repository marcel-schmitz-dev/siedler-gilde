import { applyOwnAvatar, resetOwnAvatar, syncOwnAvatar } from "./avatar.js";
import { onSessionChange } from "./auth.js";
import { supabase } from "./supabase.js";
// ==================================================
// MITGLIEDERBEREICH
// Sichtbar ist er über body.is-authenticated (siehe auth.ts + _member.scss).
// Hier werden nur die Inhalte befüllt und die Navigation gesteuert.
// ==================================================
const SECTION_IDS = [
    "member-area",
    "member-cards",
    "member-skills",
    "member-news",
    "member-minigames",
];
// Markiert den passenden Menüpunkt (Sidebar + Header) anhand seines href, z. B. "#member-skills"
export function setActiveMenu(href) {
    document
        .querySelectorAll(".member-menu__link[data-member-link], .nav-link--member")
        .forEach((link) => {
        const isActive = link.getAttribute("href") === href;
        link.classList.toggle("is-active", link.classList.contains("member-menu__link") && isActive);
        link.classList.toggle("active", link.classList.contains("nav-link") && isActive);
    });
}
export function initMember() {
    const area = document.querySelector("#member-area");
    if (!area) {
        return;
    }
    let wasLoggedIn = false;
    let sessionChecked = false; // false, bis die Sitzung beim Seitenstart einmal geprüft wurde
    // =========================
    // HILFSFUNKTIONEN
    // =========================
    function getDisplayName(session) {
        const meta = session.user.user_metadata;
        return meta?.username ?? session.user.email?.split("@")[0] ?? "Siedler";
    }
    function getInitials(name) {
        const parts = name.trim().split(/[\s._-]+/).filter(Boolean);
        if (parts.length >= 2) {
            return (parts[0][0] + parts[1][0]).toUpperCase();
        }
        return name.trim().slice(0, 2).toUpperCase() || "GV";
    }
    function formatLastLogin(isoDate) {
        if (!isoDate) {
            return "–";
        }
        const date = new Date(isoDate);
        const now = new Date();
        const time = date.toLocaleTimeString("de-DE", {
            hour: "2-digit",
            minute: "2-digit",
        });
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        const dayDifference = Math.round((startOfToday.getTime() - startOfDate.getTime()) / 86400000);
        if (dayDifference === 0) {
            return `Heute, ${time} Uhr`;
        }
        if (dayDifference === 1) {
            return `Gestern, ${time} Uhr`;
        }
        return `${date.toLocaleDateString("de-DE")}, ${time} Uhr`;
    }
    // =========================
    // INHALTE BEFÜLLEN
    // =========================
    function fillMemberData(session) {
        const name = getDisplayName(session);
        const initials = getInitials(name);
        document.querySelectorAll("[data-member-name]").forEach((element) => {
            element.textContent = name;
        });
        document.querySelectorAll("[data-member-initials]").forEach((element) => {
            element.textContent = initials;
            element.dataset.initialsText = initials;
        });
        const headerAvatar = document.querySelector("#auth-user-avatar");
        if (headerAvatar) {
            headerAvatar.textContent = initials;
            headerAvatar.dataset.initialsText = initials;
        }
        applyOwnAvatar();
        const lastLogin = document.querySelector("#member-last-login");
        if (lastLogin) {
            lastLogin.textContent = formatLastLogin(session.user.last_sign_in_at);
        }
    }
    onSessionChange((session) => {
        const loggedIn = session !== null;
        if (session) {
            fillMemberData(session);
            void syncOwnAvatar(session.user.id);
        }
        else {
            resetOwnAvatar();
        }
        // Beim Wechsel ausgeloggt <-> eingeloggt wieder nach oben springen
        if (loggedIn !== wasLoggedIn) {
            // Nach einer Anmeldung (nicht beim Seitenstart) im Mitgliederbereich landen,
            // auch wenn gerade der Hash einer Startseiten-Sektion (#about …) in der Adresse steht
            if (loggedIn && sessionChecked && window.location.hash) {
                window.history.replaceState(null, "", window.location.pathname + window.location.search);
                window.dispatchEvent(new HashChangeEvent("hashchange"));
            }
            window.scrollTo(0, 0);
            wasLoggedIn = loggedIn;
        }
        sessionChecked = true;
    });
    // =========================
    // ABMELDEN (Sidebar)
    // =========================
    document.querySelector("#member-logout")?.addEventListener("click", () => {
        void supabase.auth.signOut();
    });
    // =========================
    // AKTIVEN MENÜPUNKT MARKIEREN
    // =========================
    function setActive(id) {
        setActiveMenu(`#${id}`);
    }
    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            // Ganz oben bleibt "Mitgliederbereich" aktiv, sonst nur wenn das Dashboard sichtbar ist
            const dashboardVisible = !document.querySelector("#member-dashboard")?.hidden;
            if (entry.isIntersecting && dashboardVisible && window.scrollY >= 160) {
                setActive(entry.target.id);
            }
        });
    }, { rootMargin: "-35% 0px -55% 0px" });
    SECTION_IDS.slice(1).forEach((id) => {
        const section = document.getElementById(id);
        if (section) {
            observer.observe(section);
        }
    });
    setActive("member-area");
    window.addEventListener("scroll", () => {
        const dashboardVisible = !document.querySelector("#member-dashboard")?.hidden;
        if (dashboardVisible && window.scrollY < 160) {
            setActive("member-area");
        }
    });
    // =========================
    // "KOMMT BALD"-HINWEIS
    // =========================
    const toast = document.createElement("div");
    toast.className = "member-toast";
    toast.setAttribute("role", "status");
    toast.textContent = "Dieser Bereich kommt bald.";
    document.body.appendChild(toast);
    let toastTimer;
    document.addEventListener("click", (event) => {
        const target = event.target.closest("[data-soon]");
        if (!target) {
            return;
        }
        event.preventDefault();
        toast.classList.add("is-visible");
        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(() => {
            toast.classList.remove("is-visible");
        }, 2200);
    });
}
//# sourceMappingURL=member.js.map