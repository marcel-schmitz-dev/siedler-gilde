import { esc, initials } from "./dom.js";
import { supabase } from "./supabase.js";
// ==================================================
// AVATARE UND ONLINE-STATUS
// profiles.avatar: null = Initialen, "game:a01" = Siedler-Avatar, "upload" = eigenes Bild im Bucket "avatars"
// ==================================================
export const GAME_AVATAR_COUNT = 56;
export const AVATAR_BUCKET = "avatars";
const URL_SECONDS = 3600;
export function gameAvatarIds() {
    return Array.from({ length: GAME_AVATAR_COUNT }, (_, index) => `a${String(index + 1).padStart(2, "0")}`);
}
export function gameAvatarSrc(id) {
    return `./assets/img/avatars/${id}.webp`;
}
export function uploadPath(userId) {
    return `${userId}/avatar.webp`;
}
function isGameRef(avatar) {
    return avatar !== null && /^game:a\d{2}$/.test(avatar);
}
// Bild-Adressen für viele Mitglieder auf einmal (userId -> Adresse); fehlt ein Eintrag, gibt es nur Initialen
export async function resolveAvatarUrls(entries) {
    const result = new Map();
    const uploads = [];
    for (const entry of entries) {
        if (isGameRef(entry.avatar)) {
            result.set(entry.userId, gameAvatarSrc(entry.avatar.slice(5)));
        }
        else if (entry.avatar === "upload") {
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
export function avatarHtml(userId, name, src, size = "md") {
    const inner = src ? `<img src="${esc(src)}" alt="" loading="lazy" />` : esc(initials(name));
    return `<span class="member-avatar member-avatar--${size}" data-avatar-user="${esc(userId)}">${inner}</span>`;
}
// --------------------------------------------------
// Online-Status (Supabase Realtime Presence)
// --------------------------------------------------
let channel = null;
let onlineIds = new Set();
let tracking = false;
export function applyPresence(root = document) {
    root.querySelectorAll("[data-avatar-user]").forEach((element) => {
        element.classList.toggle("is-online", onlineIds.has(element.dataset.avatarUser ?? ""));
    });
}
export function startPresence(userId, show) {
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
export function setShowOnline(show) {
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
export function stopPresence() {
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
let ownUserId = null;
let ownSrc = null;
let ownRef = null;
let ownShowOnline = true;
export function getOwnAvatar() {
    return { ref: ownRef, src: ownSrc ?? undefined };
}
export function getShowOnline() {
    return ownShowOnline;
}
export function applyOwnAvatar() {
    document.querySelectorAll("[data-member-initials], #auth-user-avatar").forEach((element) => {
        element.classList.toggle("has-image", ownSrc !== null);
        if (ownSrc) {
            element.innerHTML = `<img src="${esc(ownSrc)}" alt="" />`;
        }
    });
}
export function setOwnAvatar(ref, src) {
    ownRef = ref;
    ownSrc = src;
    if (!src) {
        // ohne Bild wieder die Initialen zeigen (sie stehen im data-Attribut)
        document.querySelectorAll("[data-member-initials], #auth-user-avatar").forEach((element) => {
            element.classList.remove("has-image");
            element.textContent = element.dataset.initialsText ?? "";
        });
        return;
    }
    applyOwnAvatar();
}
// Bei jeder Sitzung aufrufen: lädt das Profil nur einmal pro Mitglied, setzt danach das Bild wieder ein
export async function syncOwnAvatar(userId) {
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
    const avatar = data?.avatar ?? null;
    ownRef = avatar;
    ownShowOnline = data?.show_online !== false;
    const urls = await resolveAvatarUrls([{ userId, avatar }]);
    ownSrc = urls.get(userId) ?? null;
    applyOwnAvatar();
    startPresence(userId, ownShowOnline);
}
export function resetOwnAvatar() {
    ownUserId = null;
    ownSrc = null;
    ownRef = null;
    stopPresence();
}
// Speichert die Wahl im Profil (null = Initialen)
export async function saveAvatarChoice(userId, avatar) {
    const { error } = await supabase.from("profiles").update({ avatar }).eq("id", userId);
    if (error) {
        return "Der Avatar konnte nicht gespeichert werden. Bitte versuche es erneut.";
    }
    return null;
}
export async function saveShowOnline(userId, show) {
    const { error } = await supabase.from("profiles").update({ show_online: show }).eq("id", userId);
    if (error) {
        return "Die Einstellung konnte nicht gespeichert werden.";
    }
    ownShowOnline = show;
    setShowOnline(show);
    return null;
}
//# sourceMappingURL=avatar.js.map