import { resolveAvatarUrls } from "./avatar.js";
import { supabase } from "./supabase.js";

// ==================================================
// VORSTELLUNGEN DER MITGLIEDER (Tabelle public.member_intros in Supabase)
// Pro Mitglied genau eine Vorstellung, user_id = auth.uid().
// ==================================================

export const INTRO_LIMITS = {
    headline: 80,
    about: 1500,
    aboutMin: 10,
    hobbies: 5,
    hobbyLength: 24,
    links: 6,
    linkTitle: 40,
    linkUrl: 300,
    sinceMin: 2010,
};

export interface IntroLink {
    title: string;
    url: string;
}

export interface MemberIntro {
    userId: string;
    username: string;
    avatar: string | null;
    avatarSrc: string | undefined;
    headline: string;
    about: string;
    playingSince: number | null;
    hobbies: string[];
    links: IntroLink[];
    updatedAt: string;
}

interface ProfileRef {
    username: string;
    avatar: string | null;
}

interface IntroRow {
    user_id: string;
    headline: string;
    about: string;
    playing_since: number | null;
    hobbies: string;
    links: unknown;
    updated_at: string;
    profiles: ProfileRef | ProfileRef[] | null;
}

const COLUMNS = "user_id, headline, about, playing_since, hobbies, links, updated_at, profiles(username, avatar)";

export function splitHobbies(text: string): string[] {
    return text
        .split(/[,;]/)
        .map((hobby) => hobby.trim().slice(0, INTRO_LIMITS.hobbyLength))
        .filter(Boolean)
        .slice(0, INTRO_LIMITS.hobbies);
}

// Nur https-Links zulassen. Ohne Angabe wird https:// ergänzt, http:// wird zu https://.
export function normalizeUrl(input: string): string | null {
    let text = input.trim();

    if (!text) {
        return null;
    }

    if (text.startsWith("http://")) {
        text = `https://${text.slice(7)}`;
    } else if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) {
        text = `https://${text}`;
    }

    try {
        const url = new URL(text);

        if (url.protocol !== "https:" || !url.hostname.includes(".") || url.href.length > INTRO_LIMITS.linkUrl) {
            return null;
        }

        return url.href;
    } catch {
        return null;
    }
}

export function hostOf(url: string): string {
    try {
        return new URL(url).hostname.replace(/^www\./, "");
    } catch {
        return url;
    }
}

function parseLinks(value: unknown): IntroLink[] {
    if (!Array.isArray(value)) {
        return [];
    }

    return value
        .filter((item): item is IntroLink => typeof item?.title === "string" && typeof item?.url === "string")
        .filter((item) => normalizeUrl(item.url) !== null)
        .map((item) => ({ title: item.title, url: item.url }));
}

function fromRow(row: IntroRow): MemberIntro {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;

    return {
        userId: row.user_id,
        username: profile?.username ?? "Unbekannt",
        avatar: profile?.avatar ?? null,
        avatarSrc: undefined,
        headline: row.headline,
        about: row.about,
        playingSince: row.playing_since,
        hobbies: splitHobbies(row.hobbies),
        links: parseLinks(row.links),
        updatedAt: row.updated_at,
    };
}

export async function loadIntros(): Promise<{ intros: MemberIntro[]; error?: string }> {
    const { data, error } = await supabase.from("member_intros").select(COLUMNS).order("updated_at", { ascending: false });

    if (error) {
        return { intros: [], error: "Die Vorstellungen konnten nicht geladen werden. Bitte versuche es später erneut." };
    }

    const intros = (data as unknown as IntroRow[]).map(fromRow);
    const urls = await resolveAvatarUrls(intros.map((intro) => ({ userId: intro.userId, avatar: intro.avatar })));

    intros.forEach((intro) => {
        intro.avatarSrc = urls.get(intro.userId);
    });

    return { intros };
}

export interface IntroInput {
    headline: string;
    about: string;
    playingSince: number | null;
    hobbies: string[];
    links: IntroLink[];
}

function translateSaveError(error: { code?: string; message: string }): string {
    if (error.code === "23514") {
        return "Die Vorstellung ist ungültig. Prüfe Länge der Texte und ob alle Links mit https:// beginnen.";
    }

    if (error.code === "42501" || error.message.toLowerCase().includes("row-level security")) {
        return "Du musst angemeldet sein, um deine Vorstellung zu speichern.";
    }

    return "Speichern hat nicht geklappt. Bitte versuche es erneut.";
}

export async function saveIntro(userId: string, input: IntroInput): Promise<string | null> {
    const { error } = await supabase.from("member_intros").upsert(
        {
            user_id: userId,
            headline: input.headline.trim(),
            about: input.about.trim(),
            playing_since: input.playingSince,
            hobbies: input.hobbies.join(", "),
            links: input.links,
        },
        { onConflict: "user_id" }
    );

    return error ? translateSaveError(error) : null;
}

export async function deleteIntro(userId: string): Promise<string | null> {
    const { error } = await supabase.from("member_intros").delete().eq("user_id", userId);

    return error ? "Löschen hat nicht geklappt. Bitte versuche es erneut." : null;
}
