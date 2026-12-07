import { isIntroHash, leaveIntros, renderIntros, renderIntroTeaser } from "./intro-view.js";
import { isMapCategory, renderMaps } from "./maps.js";
import { setActiveMenu } from "./member.js";
import { renderMinigames, renderMinigamesTeaser } from "./minigames.js";
import { NEWS_HASH, renderNewsPage, renderNewsTeaser } from "./news.js";
import { renderSimulator, renderSimulatorTeaser } from "./simulator.js";
import { onSessionChange } from "./auth.js";
import { getCurrentUser } from "./skill-builds.js";
import { initSkillBuilds, isSkillBuildsHash, leaveSkillBuilds, renderSkillBuilds } from "./skill-builds-view.js";
import { renderSpecialists } from "./specialists.js";
import { TACTIC_HASH, leaveTactic, renderTacticView } from "./tactic-view.js";

// ==================================================
// UNTERSEITEN IM MITGLIEDERBEREICH
// #generaele, #entdecker, #bevorzugte-skills, #vorstellungen, #neuigkeiten, #kampfsimulator, #minigames, #karten-<kategorie>, #taktikkarte-<id>
// Alles andere zeigt das Dashboard (und scrollt zu einem Abschnitt).
// ==================================================

export function initViews(): void {
    const dashboard = document.querySelector<HTMLElement>("#member-dashboard");
    const view = document.querySelector<HTMLElement>("#member-view");

    if (!dashboard || !view) {
        return;
    }

    initSkillBuilds();

    const teaser = document.querySelector<HTMLElement>("#minigames-teaser");

    if (teaser) {
        renderMinigamesTeaser(teaser);
    }

    const newsTeaser = document.querySelector<HTMLElement>("#news-teaser");

    if (newsTeaser) {
        renderNewsTeaser(newsTeaser);
    }

    // Vorstellungen gibt es nur nach dem Login; neu laden, wenn man zum Dashboard zurückkommt
    const introTeaser = document.querySelector<HTMLElement>("#intro-teaser");
    let introTeaserUser: string | null = null;

    function loadIntroTeaser(): void {
        if (introTeaser && introTeaserUser) {
            void renderIntroTeaser(introTeaser);
        }
    }

    onSessionChange((session) => {
        const id = session?.user.id ?? null;

        if (id !== introTeaserUser) {
            introTeaserUser = id;
            loadIntroTeaser();
        }
    });

    const simTeaser = document.querySelector<HTMLElement>("#sim-teaser");

    if (simTeaser) {
        renderSimulatorTeaser(simTeaser);
    }

    function showView(menuHref: string): void {
        dashboard!.hidden = true;
        view!.hidden = false;
        setActiveMenu(menuHref);
        window.scrollTo(0, 0);
    }

    // Alle IDs der öffentlichen Startseite (home, history, founder, about, news, guild …)
    const publicIds = new Set(
        Array.from(document.querySelectorAll<HTMLElement>(".public-site [id]")).map((element) => element.id)
    );

    let wasHomeView = false;

    function route(): void {
        const hash = decodeURIComponent(window.location.hash.slice(1));

        if (!hash.startsWith(TACTIC_HASH)) {
            leaveTactic();
        }

        if (!isIntroHash(hash)) {
            leaveIntros();
        }

        // Startseite (für Mitglieder per "Startseite" erreichbar)
        const isHomeView = publicIds.has(hash);

        document.body.classList.toggle("is-home-view", isHomeView);

        if (isHomeView) {
            wasHomeView = true;

            // erst nach dem Einblenden scrollen, sonst ist das Ziel noch unsichtbar
            window.requestAnimationFrame(() => {
                if (hash === "home") {
                    window.scrollTo(0, 0);
                } else {
                    document.getElementById(hash)?.scrollIntoView();
                }
            });

            return;
        }

        if (hash === "generaele") {
            renderSpecialists(view!, "generals");
            showView("#member-skills");
            return;
        }

        if (hash === "entdecker") {
            renderSpecialists(view!, "explorers");
            showView("#member-skills");
            return;
        }

        if (isSkillBuildsHash(hash)) {
            void renderSkillBuilds(view!);
            showView("#member-skills");
            return;
        }

        if (hash === NEWS_HASH) {
            leaveSkillBuilds();
            renderNewsPage(view!);
            showView("#member-area");
            return;
        }

        if (isIntroHash(hash)) {
            leaveSkillBuilds();
            void renderIntros(view!);
            showView("#vorstellungen");
            return;
        }

        if (hash.startsWith(TACTIC_HASH)) {
            leaveSkillBuilds();
            void renderTacticView(view!, hash.slice(TACTIC_HASH.length));
            showView("#member-cards");
            return;
        }

        leaveSkillBuilds();

        if (hash === "kampfsimulator") {
            renderSimulator(view!);
            showView("#kampfsimulator");
            return;
        }

        if (hash === "minigames") {
            renderMinigames(view!);
            showView("#minigames");
            return;
        }

        if (hash.startsWith("karten-") && isMapCategory(hash.slice(7))) {
            renderMaps(view!, hash.slice(7) as Parameters<typeof renderMaps>[1]);
            showView("#member-cards");
            return;
        }

        // Dashboard
        const wasHidden = dashboard!.hidden || wasHomeView;

        wasHomeView = false;

        dashboard!.hidden = false;
        view!.hidden = true;
        view!.innerHTML = "";

        if (wasHidden) {
            loadIntroTeaser();

            const target = hash ? document.getElementById(hash) : null;

            if (target) {
                target.scrollIntoView();
            } else {
                window.scrollTo(0, 0);
            }
        }
    }

    window.addEventListener("hashchange", route);

    // Klick auf den eigenen Avatar in der Seitenleiste: Auswahlfenster öffnen
    document.addEventListener("click", (event) => {
        if (!(event.target as HTMLElement).closest("[data-avatar-edit]")) {
            return;
        }

        void Promise.all([import("./avatar-picker.js"), import("./avatar.js"), getCurrentUser()]).then(
            ([picker, avatars, user]) => {
                if (!user) {
                    return;
                }

                const own = avatars.getOwnAvatar();

                picker.openAvatarPicker(user, own.ref, own.src, () => {
                    // aktuelle Seite neu aufbauen, damit der neue Avatar überall erscheint
                    window.dispatchEvent(new HashChangeEvent("hashchange"));
                });
            }
        );
    });

    // Ganze Skill-/Karten-Kachel klickbar machen
    document.addEventListener("click", (event) => {
        const target = event.target as HTMLElement;

        if (target.closest("a, button")) {
            return;
        }

        const go = target.closest<HTMLElement>("[data-go]");

        if (go?.dataset.go) {
            window.location.hash = go.dataset.go;
        }
    });

    route();
}
