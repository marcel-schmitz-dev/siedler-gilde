import {
    AVATAR_BUCKET,
    avatarHtml,
    gameAvatarIds,
    gameAvatarSrc,
    getShowOnline,
    resolveAvatarUrls,
    saveAvatarChoice,
    saveShowOnline,
    setOwnAvatar,
    uploadPath,
} from "./avatar.js";
import type { CurrentUser } from "./skill-builds.js";
import { supabase } from "./supabase.js";

// ==================================================
// FENSTER "AVATAR WÄHLEN": Siedler-Avatare, eigenes Bild oder Initialen
// Eigenes Fenster (nicht das gemeinsame Dialog-Fenster), damit ein offenes Formular dahinter erhalten bleibt.
// ==================================================

const SIZE = 256;

export interface AvatarChange {
    avatar: string | null;
    src: string | undefined;
}

// Bild mittig quadratisch zuschneiden, auf 256 x 256 verkleinern und als WebP ausgeben
async function toSquareWebp(file: File): Promise<Blob> {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");

    canvas.width = SIZE;
    canvas.height = SIZE;

    const context = canvas.getContext("2d");

    if (!context) {
        throw new Error("Canvas nicht verfügbar");
    }

    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
    bitmap.close();

    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Umwandeln fehlgeschlagen"))), "image/webp", 0.85);
    });
}

export function openAvatarPicker(
    user: CurrentUser,
    current: string | null,
    currentSrc: string | undefined,
    onChanged: (change: AvatarChange) => void
): void {
    const dialog = document.createElement("dialog");

    dialog.className = "member-dialog member-dialog--wide";

    dialog.innerHTML = `
        <div class="member-dialog__panel">
            <button type="button" class="member-dialog__close" data-dialog-close aria-label="Fenster schließen">×</button>

            <h3 class="wiz-title">Dein Avatar</h3>

            <div class="avatar-picker__current">
                <span id="avatar-preview">${avatarHtml(user.id, user.username, currentSrc, "xl")}</span>
                <p class="dlg-note">Der Avatar erscheint statt deiner Initialen in der Seitenleiste, in der Kopfzeile und in der Vorstellungsrunde.</p>
            </div>

            <h4 class="intro-subtitle">Siedler-Avatare</h4>
            <div class="avatar-picker__grid" id="avatar-grid">
                ${gameAvatarIds()
                    .map(
                        (id) => `
                    <button type="button" class="avatar-picker__item${current === `game:${id}` ? " is-selected" : ""}" data-id="${id}" aria-label="Avatar ${id.slice(1)} wählen">
                        <img src="${gameAvatarSrc(id)}" alt="" loading="lazy" />
                    </button>`
                    )
                    .join("")}
            </div>

            <h4 class="intro-subtitle">Eigenes Bild</h4>
            <div class="avatar-picker__upload">
                <label class="avatar-picker__consent">
                    <input type="checkbox" id="avatar-consent" />
                    <span>Ich habe die Rechte an diesem Bild und es zeigt keine anderen Personen ohne deren Einverständnis. Mir ist klar, dass alle angemeldeten Mitglieder es sehen können.</span>
                </label>
                <div class="dlg-actions">
                    <label class="wiz-button wiz-button--ghost avatar-picker__file" id="avatar-file-label" aria-disabled="true">
                        Bild auswählen
                        <input type="file" id="avatar-file" accept="image/png,image/jpeg,image/webp" hidden disabled />
                    </label>
                    <button type="button" class="wiz-button wiz-button--ghost" id="avatar-reset">Nur Initialen verwenden</button>
                </div>
                <p class="intro-note">Das Bild wird mittig quadratisch zugeschnitten und im Browser auf ${SIZE} × ${SIZE} Pixel verkleinert.</p>
            </div>

            <label class="avatar-picker__online">
                <input type="checkbox" id="avatar-online" ${getShowOnline() ? "checked" : ""} />
                <span>Anderen Mitgliedern zeigen, wenn ich online bin (grüner Punkt)</span>
            </label>

            <p class="wiz-message" id="avatar-message" role="alert"></p>
        </div>`;

    dialog.addEventListener("click", (event) => {
        const target = event.target as HTMLElement;

        if (target === dialog || target.closest("[data-dialog-close]")) {
            dialog.close();
        }
    });

    dialog.addEventListener("close", () => dialog.remove());

    document.body.appendChild(dialog);
    dialog.showModal();

    const message = dialog.querySelector<HTMLElement>("#avatar-message")!;
    const preview = dialog.querySelector<HTMLElement>("#avatar-preview")!;
    const consent = dialog.querySelector<HTMLInputElement>("#avatar-consent")!;
    const file = dialog.querySelector<HTMLInputElement>("#avatar-file")!;
    const fileLabel = dialog.querySelector<HTMLElement>("#avatar-file-label")!;

    let selected = current;

    function finish(avatar: string | null, src: string | undefined): void {
        selected = avatar;
        setOwnAvatar(avatar, src ?? null);
        preview.innerHTML = avatarHtml(user.id, user.username, src, "xl");

        dialog.querySelectorAll<HTMLElement>(".avatar-picker__item").forEach((item) => {
            item.classList.toggle("is-selected", avatar === `game:${item.dataset.id}`);
        });

        onChanged({ avatar, src });
    }

    dialog.querySelector("#avatar-grid")!.addEventListener("click", async (event) => {
        const button = (event.target as HTMLElement).closest<HTMLElement>(".avatar-picker__item");

        if (!button?.dataset.id) {
            return;
        }

        message.textContent = "";

        const choice = `game:${button.dataset.id}`;
        const error = await saveAvatarChoice(user.id, choice);

        if (error) {
            message.textContent = error;
            return;
        }

        finish(choice, gameAvatarSrc(button.dataset.id));
    });

    dialog.querySelector("#avatar-reset")!.addEventListener("click", async () => {
        message.textContent = "";

        const error = await saveAvatarChoice(user.id, null);

        if (error) {
            message.textContent = error;
            return;
        }

        if (selected === "upload") {
            await supabase.storage.from(AVATAR_BUCKET).remove([uploadPath(user.id)]);
        }

        finish(null, undefined);
    });

    consent.addEventListener("change", () => {
        file.disabled = !consent.checked;
        fileLabel.setAttribute("aria-disabled", String(!consent.checked));
        fileLabel.classList.toggle("is-disabled", !consent.checked);
    });

    fileLabel.classList.add("is-disabled");

    file.addEventListener("change", async () => {
        const picked = file.files?.[0];

        file.value = "";

        if (!picked || !consent.checked) {
            return;
        }

        message.textContent = "";

        if (!picked.type.startsWith("image/") || picked.size > 15 * 1024 * 1024) {
            message.textContent = "Bitte wähle ein Bild (PNG, JPG oder WebP) bis 15 MB.";
            return;
        }

        try {
            const blob = await toSquareWebp(picked);

            const { error: uploadError } = await supabase.storage
                .from(AVATAR_BUCKET)
                .upload(uploadPath(user.id), blob, { upsert: true, contentType: "image/webp", cacheControl: "0" });

            if (uploadError) {
                message.textContent = "Das Bild konnte nicht hochgeladen werden. Bitte versuche es erneut.";
                return;
            }

            const error = await saveAvatarChoice(user.id, "upload");

            if (error) {
                message.textContent = error;
                return;
            }

            const urls = await resolveAvatarUrls([{ userId: user.id, avatar: "upload" }]);

            finish("upload", urls.get(user.id));
        } catch {
            message.textContent = "Dieses Bild konnte nicht gelesen werden. Versuche ein anderes.";
        }
    });

    dialog.querySelector<HTMLInputElement>("#avatar-online")!.addEventListener("change", async (event) => {
        const error = await saveShowOnline(user.id, (event.target as HTMLInputElement).checked);

        message.textContent = error ?? "";
    });

}
