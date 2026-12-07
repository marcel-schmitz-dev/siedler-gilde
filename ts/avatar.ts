import { esc, initials } from "./dom.js";
import { supabase } from "./supabase.js";

// ==================================================
// AVATARE UND ONLINE-STATUS
// profiles.avatar: null = Initialen, "game:a01" = Siedler-Avatar, "upload" = eigenes Bild im Bucket "avatars"
// ==================================================

export const GAME_AVATAR_COUNT = 56;
export const AVATAR_BUCKET = "avatars";
const URL_SECONDS = 3600;

export function gameAvatarIds(): string[] {
    return Array.from({ length: GAME_AVATAR_COUNT }, (_, index) => `a${String(index + 1).padStart(2, "0")}`);
}

export function gameAvatarSrc(id: string): string {
    return `./assets/img/avatars/${id}.webp`;
}

export function uploadPath(userId: string): string {
    return `${userId}/avatar.webp`;
}

function isGameRef(avatar: string | null): avatar is string {
    return avatar !== null && /^game:a\d{2}$/.test(avatar);
}

export interface AvatarEntry {
    userId: string;
    avatar: string | null;
}

// Bild-Adressen für viele Mitglieder auf einmal (userId -> Adresse); fehlt ein Eintrag, gibt es nur Initialen
export async function resolveAvatarUrls(entries: AvatarEntry[]): Promise<Map<string, string>> {
    const result = new Map<string, string>();
    const uploads: AvatarEntry[] = [];

    for (const entry of entries) {
        if (isGameRef(entry.avatar)) {
            result.set(entry.userId, gameAvatarSrc(entry.avatar.slice(5)));
        } else if (entry.avatar === "upload") {
            uploads.push(entry);
        }
    }

    if (uploads.length) {
        const { data } = await supabase.storage
            .from(AVATAR_BUCKET)
            .createSignedUrls(uploads.map((entry) => uploadPath(entry.userId)), URL_SECONDS);

        data?.forEach((item, index) => {
            if (item.signedUrl) {
                result.set(uploads[index].userId, item.signedUrl);
            }
        });
    }

    return result;
}

type AvatarSize = "sm" | "md" | "lg" | "xl";

export function avatarHtml(userId: string, name: string, src: string | undefined, size: AvatarSize = "md"): string {
    const inner = src ? `<img src="${esc(src)}" alt="" loading="lazy" />` : esc(initials(name));

    return `<span class="member-avatar member-avatar--${size}" data-avatar-user="${esc(userId)}">${inner}</span>`;
}

// --------------------------------------------------
// Online-Status (Supabase Realtime Presence)
// --------------------------------------------------

let channel: ReturnType<typeof supabase.channel> | null = null;
let onlineIds = new Set<string>();
let tracking = false;

export function applyPresence(root: ParentNode = document): void {
    root.querySelectorAll<HTMLElement>("[data-avatar-user]").forEach((element) => {
        element.classList.toggle("is-online", onlineIds.has(element.dataset.avatarUser ?? ""));
    });
}

export function startPresence(userId: string, show: boolean): void {
    stopPresence();

    const room = supabase.channel("gvg-online", { config: { presence: { key: userId } } });

    channel = room;

    room.on("presence", { event: "sync" }, () => {
        onlineIds = new Set(Object.keys(room.presenceState()));
        applyPresence();
    });

    room.subscribe((status) => {
        if (status === "SUBSCRIBED" && show) {
            tracking = true;
            void room.track({ at: Date.now() });
        }
    });
}

export function setShowOnline(show: boolean): void {
    if (!channel) {
        return;
    }

    if (show && !tracking) {
        tracking = true;
        void channel.track({ at: Date.now() });
    }

    if (!show && tracking) {
        tracking = false;
        void channel.untrack();
    }
}

export function stopPresence(): void {
    if (channel) {
        void supabase.removeChannel(channel);
    }

    channel = null;
    tracking = false;
    onlineIds = new Set();
}

// --------------------------------------------------
// Eigener Avatar (Sidebar und Kopfzeile)
// --------------------------------------------------

let ownUserId: string | null = null;
let ownSrc: string | null = null;
let ownRef: string | null = null;
let ownShowOnline = true;

export function getOwnAvatar(): { ref: string | null; src: string | undefined } {
    return { ref: ownRef, src: ownSrc ?? undefined };
}

export function getShowOnline(): boolean {
    return ownShowOnline;
}

export function applyOwnAvatar(): void {
    document.querySelectorAll<HTMLElement>("[data-member-initials], #auth-user-avatar").forEach((element) => {
        element.classList.toggle("has-image", ownSrc !== null);

        if (ownSrc) {
            element.innerHTML = `<img src="${esc(ownSrc)}" alt="" />`;
        }
    });
}

export function setOwnAvatar(ref: string | null, src: string | null): void {
    ownRef = ref;
    ownSrc = src;

    if (!src) {
        // ohne Bild wieder die Initialen zeigen (sie stehen im data-Attribut)
        document.querySelectorAll<HTMLElement>("[data-member-initials], #auth-user-avatar").forEach((element) => {
            element.classList.remove("has-image");
            element.textContent = element.dataset.initialsText ?? "";
        });
        return;
    }

    applyOwnAvatar();
}

// Bei jeder Sitzung aufrufen: lädt das Profil nur einmal pro Mitglied, setzt danach das Bild wieder ein
export async function syncOwnAvatar(userId: string): Promise<void> {
    if (ownUserId === userId) {
        applyOwnAvatar();
        return;
    }

    ownUserId = userId;
    ownSrc = null;
    ownRef = null;

    const { data } = await supabase.from("profiles").select("avatar, show_online").eq("id", userId).maybeSingle();

    if (ownUserId !== userId) {
        return;
    }

    const avatar = (data?.avatar as string | null | undefined) ?? null;

    ownRef = avatar;
    ownShowOnline = data?.show_online !== false;

    const urls = await resolveAvatarUrls([{ userId, avatar }]);

    ownSrc = urls.get(userId) ?? null;
    applyOwnAvatar();
    startPresence(userId, ownShowOnline);
}

export function resetOwnAvatar(): void {
    ownUserId = null;
    ownSrc = null;
    ownRef = null;
    stopPresence();
}

// Speichert die Wahl im Profil (null = Initialen)
export async function saveAvatarChoice(userId: string, avatar: string | null): Promise<string | null> {
    const { error } = await supabase.from("profiles").update({ avatar }).eq("id", userId);

    if (error) {
        return "Der Avatar konnte nicht gespeichert werden. Bitte versuche es erneut.";
    }

    return null;
}

export async function saveShowOnline(userId: string, show: boolean): Promise<string | null> {
    const { error } = await supabase.from("profiles").update({ show_online: show }).eq("id", userId);

    if (error) {
        return "Die Einstellung konnte nicht gespeichert werden.";
    }

    ownShowOnline = show;
    setShowOnline(show);

    return null;
}
