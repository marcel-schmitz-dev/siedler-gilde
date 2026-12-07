import { applyPresence, avatarHtml, getOwnAvatar } from "./avatar.js";
import { esc, openDialog } from "./dom.js";
import { INTRO_LIMITS, deleteIntro, hostOf, loadIntros, normalizeUrl, saveIntro, splitHobbies } from "./intro-store.js";
import type { IntroLink, MemberIntro } from "./intro-store.js";
import { getCurrentUser } from "./skill-builds.js";
import type { CurrentUser } from "./skill-builds.js";

// ==================================================
// UNTERSEITE "VORSTELLUNGSRUNDE" (#vorstellungen)
// Karten aller Mitglieder, Großansicht im Fenster, eigene Vorstellung anlegen/ändern/löschen
// ==================================================

const VIEW_HASH = "vorstellungen";
let currentRoot: HTMLElement | null = null;

function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function hobbyTags(intro: MemberIntro): string {
    return intro.hobbies.length
        ? `<div class="spec-tags">${intro.hobbies.map((hobby) => `<span class="spec-tag">${esc(hobby)}</span>`).join("")}</div>`
        : "";
}

function cardHtml(intro: MemberIntro, userId: string | undefined): string {
    const mine = intro.userId === userId;

    return `
        <article class="intro-card${mine ? " is-mine" : ""}" data-id="${esc(intro.userId)}" tabindex="0">
            <header>
                ${avatarHtml(intro.userId, intro.username, intro.avatarSrc, "md")}
                <div>
                    <h3>${esc(intro.username)}</h3>
                    <p class="intro-card__headline">${intro.headline ? esc(intro.headline) : "Mitglied der Gilde"}</p>
                </div>
                ${mine ? `<span class="spec-tag spec-tag--gold">Du</span>` : ""}
            </header>
            <p class="intro-card__text">${esc(intro.about)}</p>
            ${hobbyTags(intro)}
            <footer>
                <span>${intro.playingSince ? `Spielt seit ${intro.playingSince}` : `Aktualisiert ${formatDate(intro.updatedAt)}`}</span>
                ${intro.links.length ? `<span><svg class="icon"><use href="#i-ext" /></svg> ${intro.links.length} ${intro.links.length === 1 ? "Link" : "Links"}</span>` : ""}
            </footer>
        </article>`;
}

function linkListHtml(links: IntroLink[]): string {
    if (!links.length) {
        return "";
    }

    return `
        <h4 class="intro-subtitle">Links</h4>
        <ul class="intro-links">
            ${links
                .map(
                    (link) => `
                <li>
                    <a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer nofollow ugc">
                        <svg class="icon"><use href="#i-ext" /></svg>
                        <span><strong>${esc(link.title)}</strong><small>${esc(hostOf(link.url))}</small></span>
                    </a>
                </li>`
                )
                .join("")}
        </ul>
        <p class="intro-note">Externe Links von Mitgliedern. Für die Inhalte der verlinkten Seiten ist die Gilde nicht verantwortlich.</p>`;
}

function openIntro(intro: MemberIntro, isMine: boolean, onEdit: () => void): void {
    const dialog = openDialog(
        `
        <header class="dlg-head">
            ${avatarHtml(intro.userId, intro.username, intro.avatarSrc, "lg")}
            <div>
                <h3>${esc(intro.username)}</h3>
                <div class="spec-tags">
                    ${intro.headline ? `<span class="spec-tag spec-tag--gold">${esc(intro.headline)}</span>` : ""}
                    ${intro.playingSince ? `<span class="spec-tag">Spielt seit ${intro.playingSince}</span>` : ""}
                </div>
            </div>
        </header>
        <p class="intro-about">${esc(intro.about)}</p>
        ${intro.hobbies.length ? `<h4 class="intro-subtitle">Hobbys</h4>${hobbyTags(intro)}` : ""}
        ${linkListHtml(intro.links)}
        ${isMine ? `<div class="dlg-actions"><button type="button" class="wiz-button" id="intro-edit">Meine Vorstellung bearbeiten</button></div>` : ""}`,
        "member-dialog--wide"
    );

    dialog.querySelector("#intro-edit")?.addEventListener("click", onEdit);
    applyPresence(dialog);
}

// --------------------------------------------------
// Formular: eigene Vorstellung
// --------------------------------------------------

function linkRowHtml(link: IntroLink = { title: "", url: "" }): string {
    return `
        <div class="intro-form__link">
            <input type="text" class="intro-link-title" placeholder="Titel, z. B. Mein Modellbau-Blog" maxlength="${INTRO_LIMITS.linkTitle}" value="${esc(link.title)}" aria-label="Titel des Links" />
            <input type="url" class="intro-link-url" placeholder="https://…" maxlength="${INTRO_LIMITS.linkUrl}" value="${esc(link.url)}" aria-label="Adresse des Links" />
            <button type="button" class="intro-form__remove" aria-label="Link entfernen">×</button>
        </div>`;
}

function openEditor(user: CurrentUser, existing: MemberIntro | undefined, onSaved: () => void): void {
    const own = getOwnAvatar();
    let avatarSrc = own.src ?? existing?.avatarSrc;
    let avatarRef = own.ref ?? existing?.avatar ?? null;
    let avatarChanged = false;

    const year = new Date().getFullYear();
    const years: string[] = [`<option value="">Keine Angabe</option>`];

    for (let y = year; y >= INTRO_LIMITS.sinceMin; y--) {
        years.push(`<option value="${y}"${existing?.playingSince === y ? " selected" : ""}>${y}</option>`);
    }

    const dialog = openDialog(
        `
        <h3 class="wiz-title">${existing ? "Meine Vorstellung bearbeiten" : "Stell dich der Gilde vor"}</h3>
        <p class="dlg-note">Sichtbar für alle angemeldeten Mitglieder, mit deinem Spielernamen <b>${esc(user.username)}</b>. Alles ist freiwillig – bitte keine Adresse, Telefonnummer oder andere private Daten eintragen.</p>

        <div class="intro-form">
            <div class="intro-form__avatar">
                <span id="intro-avatar">${avatarHtml(user.id, user.username, avatarSrc, "lg")}</span>
                <div>
                    <button type="button" class="member-outline-button" id="intro-avatar-button">Avatar wählen oder hochladen</button>
                    <p class="intro-note">Statt deiner Initialen erscheint dein Siedler-Avatar oder ein eigenes Bild.</p>
                </div>
            </div>

            <label class="view-field">
                <span>Überschrift / Motto (optional)</span>
                <input type="text" id="intro-headline" maxlength="${INTRO_LIMITS.headline}" placeholder="z. B. Baumeister aus Leidenschaft" value="${esc(existing?.headline ?? "")}" />
            </label>

            <div class="intro-form__row">
                <label class="view-field">
                    <span>Spielt Siedler Online seit</span>
                    <select id="intro-since">${years.join("")}</select>
                </label>
                <label class="view-field">
                    <span>Hobbys (mit Komma trennen, höchstens ${INTRO_LIMITS.hobbies})</span>
                    <input type="text" id="intro-hobbies" maxlength="120" placeholder="z. B. Modellbau, Radfahren" value="${esc(existing ? existing.hobbies.join(", ") : "")}" />
                </label>
            </div>

            <label class="view-field">
                <span>Über mich</span>
                <textarea id="intro-about" rows="6" maxlength="${INTRO_LIMITS.about}" placeholder="Wer bist du, was machst du im Spiel, was machst du sonst gern?">${esc(existing?.about ?? "")}</textarea>
                <small class="intro-form__count" id="intro-count"></small>
            </label>

            <fieldset class="intro-form__links">
                <legend>Links (höchstens ${INTRO_LIMITS.links}, nur https://)</legend>
                <div id="intro-link-list">${(existing?.links ?? []).map((link) => linkRowHtml(link)).join("")}</div>
                <button type="button" class="member-outline-button" id="intro-add-link">+ Link hinzufügen</button>
            </fieldset>
        </div>

        <p class="wiz-message" id="intro-message" role="alert"></p>

        <div class="dlg-actions">
            <button type="button" class="wiz-button" id="intro-save">Speichern</button>
            <button type="button" class="wiz-button wiz-button--ghost" data-dialog-close>Abbrechen</button>
            ${existing ? `<button type="button" class="wiz-button wiz-button--danger" id="intro-delete">Vorstellung löschen</button>` : ""}
        </div>`,
        "member-dialog--wide"
    );

    const message = dialog.querySelector<HTMLElement>("#intro-message")!;
    const list = dialog.querySelector<HTMLElement>("#intro-link-list")!;
    const about = dialog.querySelector<HTMLTextAreaElement>("#intro-about")!;
    const count = dialog.querySelector<HTMLElement>("#intro-count")!;
    const addButton = dialog.querySelector<HTMLButtonElement>("#intro-add-link")!;
    const saveButton = dialog.querySelector<HTMLButtonElement>("#intro-save")!;

    function updateCount(): void {
        count.textContent = `${about.value.trim().length} / ${INTRO_LIMITS.about} Zeichen (mindestens ${INTRO_LIMITS.aboutMin})`;
    }

    function updateAddButton(): void {
        addButton.hidden = list.children.length >= INTRO_LIMITS.links;
    }

    updateCount();
    updateAddButton();
    about.addEventListener("input", updateCount);

    // Der Avatar wird sofort im Profil gespeichert; die Seite dahinter lädt beim Schließen neu
    dialog.querySelector("#intro-avatar-button")!.addEventListener("click", () => {
        void import("./avatar-picker.js").then(({ openAvatarPicker }) => {
            openAvatarPicker(user, avatarRef, avatarSrc, (change) => {
                avatarRef = change.avatar;
                avatarSrc = change.src;
                avatarChanged = true;
                dialog.querySelector("#intro-avatar")!.innerHTML = avatarHtml(user.id, user.username, avatarSrc, "lg");
                applyPresence(dialog);
            });
        });
    });

    dialog.addEventListener(
        "close",
        () => {
            if (avatarChanged) {
                onSaved();
            }
        },
        { once: true }
    );
    applyPresence(dialog);

    addButton.addEventListener("click", () => {
        list.insertAdjacentHTML("beforeend", linkRowHtml());
        updateAddButton();
        list.querySelector<HTMLInputElement>(".intro-form__link:last-child .intro-link-title")?.focus();
    });

    list.addEventListener("click", (event) => {
        const remove = (event.target as HTMLElement).closest(".intro-form__remove");

        if (remove) {
            remove.closest(".intro-form__link")?.remove();
            updateAddButton();
        }
    });

    saveButton.addEventListener("click", async () => {
        message.textContent = "";

        const text = about.value.trim();

        if (text.length < INTRO_LIMITS.aboutMin) {
            message.textContent = `Erzähl bitte etwas mehr über dich (mindestens ${INTRO_LIMITS.aboutMin} Zeichen).`;
            return;
        }

        const links: IntroLink[] = [];

        for (const row of Array.from(list.querySelectorAll<HTMLElement>(".intro-form__link"))) {
            const title = row.querySelector<HTMLInputElement>(".intro-link-title")!.value.trim();
            const rawUrl = row.querySelector<HTMLInputElement>(".intro-link-url")!.value.trim();

            if (!title && !rawUrl) {
                continue;
            }

            const url = normalizeUrl(rawUrl);

            if (!title || !url) {
                message.textContent = "Jeder Link braucht einen Titel und eine gültige Adresse (https://…).";
                return;
            }

            links.push({ title, url });
        }

        const since = dialog.querySelector<HTMLSelectElement>("#intro-since")!.value;

        saveButton.disabled = true;

        const error = await saveIntro(user.id, {
            headline: dialog.querySelector<HTMLInputElement>("#intro-headline")!.value,
            about: text,
            playingSince: since ? Number(since) : null,
            hobbies: splitHobbies(dialog.querySelector<HTMLInputElement>("#intro-hobbies")!.value),
            links,
        });

        saveButton.disabled = false;

        if (error) {
            message.textContent = error;
            return;
        }

        avatarChanged = false;
        dialog.close();
        onSaved();
    });

    dialog.querySelector("#intro-delete")?.addEventListener("click", async () => {
        if (!window.confirm("Deine Vorstellung wirklich löschen?")) {
            return;
        }

        const error = await deleteIntro(user.id);

        if (error) {
            message.textContent = error;
            return;
        }

        avatarChanged = false;
        dialog.close();
        onSaved();
    });
}

// --------------------------------------------------
// Seite
// --------------------------------------------------

export async function renderIntros(root: HTMLElement): Promise<void> {
    currentRoot = root;

    root.innerHTML = `
        <div class="intro-page">
        <a href="#member-area" class="view-back">← Zurück zum Mitgliederbereich</a>

        <div class="view-title">
            <svg class="member-panel__icon"><use href="#i-users" /></svg>
            <div>
                <h2>Vorstellungsrunde</h2>
                <p>Lerne die Gründer von Goldenau kennen – wer wir sind, was wir sonst gern machen und wo ihr mehr von uns findet.</p>
            </div>
        </div>

        <div class="view-toolbar">
            <label class="view-field view-field--search">
                <span>Suche</span>
                <input type="search" id="intro-search" placeholder="Name, Hobby oder Stichwort …" autocomplete="off" />
            </label>
            <label class="view-field">
                <span>Sortieren nach</span>
                <select id="intro-sort">
                    <option value="new">Zuletzt aktualisiert</option>
                    <option value="name">Name (A–Z)</option>
                </select>
            </label>
            <button type="button" class="member-outline-button" id="intro-mine" disabled>Meine Vorstellung</button>
            <span class="view-count" id="intro-total" aria-live="polite"></span>
        </div>

        <div class="intro-grid" id="intro-grid"><p class="view-empty">Vorstellungen werden geladen …</p></div>
        </div>
    `;

    const grid = root.querySelector<HTMLElement>("#intro-grid")!;
    const search = root.querySelector<HTMLInputElement>("#intro-search")!;
    const sort = root.querySelector<HTMLSelectElement>("#intro-sort")!;
    const total = root.querySelector<HTMLElement>("#intro-total")!;
    const mineButton = root.querySelector<HTMLButtonElement>("#intro-mine")!;

    const [user, result] = await Promise.all([getCurrentUser(), loadIntros()]);

    if (currentRoot !== root) {
        return; // Nutzer ist inzwischen woanders hin gewechselt
    }

    if (result.error) {
        grid.innerHTML = `<p class="view-empty">${esc(result.error)}</p>`;
        return;
    }

    const intros = result.intros;
    const mine = intros.find((intro) => intro.userId === user?.id);

    function reload(): void {
        if (currentRoot === root) {
            void renderIntros(root);
        }
    }

    mineButton.disabled = !user;
    mineButton.textContent = mine ? "Meine Vorstellung bearbeiten" : "Mich vorstellen";
    mineButton.addEventListener("click", () => {
        if (user) {
            openEditor(user, mine, reload);
        }
    });

    function update(): void {
        const query = search.value.trim().toLowerCase();

        const list = intros
            .filter((intro) => `${intro.username} ${intro.headline} ${intro.hobbies.join(" ")} ${intro.about}`.toLowerCase().includes(query))
            .sort((a, b) => {
                // die eigene Vorstellung steht immer vorn
                if ((a.userId === user?.id) !== (b.userId === user?.id)) {
                    return a.userId === user?.id ? -1 : 1;
                }

                if (sort.value === "name") {
                    return a.username.localeCompare(b.username, "de");
                }

                return b.updatedAt.localeCompare(a.updatedAt);
            });

        grid.innerHTML = list.length
            ? list.map((intro) => cardHtml(intro, user?.id)).join("")
            : `<p class="view-empty">${intros.length ? "Keine Vorstellung passt zur Suche." : "Noch hat sich niemand vorgestellt – mach mit „Mich vorstellen“ den Anfang!"}</p>`;

        total.textContent = `${list.length} von ${intros.length}`;
        applyPresence(grid);
    }

    update();
    search.addEventListener("input", update);
    sort.addEventListener("change", update);

    function open(card: HTMLElement | null): void {
        const intro = intros.find((entry) => entry.userId === card?.dataset.id);

        if (intro) {
            openIntro(intro, intro.userId === user?.id, () => {
                if (user) {
                    openEditor(user, intro, reload);
                }
            });
        }
    }

    grid.addEventListener("click", (event) => open((event.target as HTMLElement).closest<HTMLElement>(".intro-card")));
    grid.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            open((event.target as HTMLElement).closest<HTMLElement>(".intro-card"));
        }
    });
}

export function isIntroHash(hash: string): boolean {
    return hash === VIEW_HASH;
}

export function leaveIntros(): void {
    currentRoot = null;
}

// --------------------------------------------------
// Kleine Vorschau auf dem Dashboard
// --------------------------------------------------

export async function renderIntroTeaser(target: HTMLElement): Promise<void> {
    const [user, result] = await Promise.all([getCurrentUser(), loadIntros()]);

    if (result.error) {
        target.innerHTML = `<p class="view-empty">${esc(result.error)}</p>`;
        return;
    }

    const latest = result.intros.slice(0, 4);
    const hasMine = result.intros.some((intro) => intro.userId === user?.id);

    target.innerHTML = latest.length
        ? latest
              .map(
                  (intro) => `
            <a href="#${VIEW_HASH}" class="intro-teaser__item">
                ${avatarHtml(intro.userId, intro.username, intro.avatarSrc, "md")}
                <span>
                    <strong>${esc(intro.username)}</strong>
                    <small>${esc(intro.headline || "Mitglied der Gilde")}</small>
                </span>
            </a>`
              )
              .join("")
        : `<p class="view-empty">Noch hat sich niemand vorgestellt – sei der Erste!</p>`;

    const cta = document.querySelector<HTMLElement>("#intro-teaser-cta");

    if (cta) {
        cta.textContent = hasMine ? "Zur Vorstellungsrunde" : "Mich vorstellen";
    }

    applyPresence(target);
}
