// ==================================================
// NEUIGKEITEN DER GILDENSEITE
// Neuester Eintrag zuerst. Neue Updates hier oben eintragen, das Dashboard zeigt die ersten vier.
// href ist optional (Ziel im Mitgliederbereich, z. B. "#vorstellungen").
// ==================================================

export interface NewsItem {
    date: string; // JJJJ-MM-TT
    title: string;
    text: string;
    image: string;
    href?: string;
}

export const NEWS: NewsItem[] = [
    {
        date: "2026-12-08",
        title: "ByteRunner live und neues Gildenwissen",
        text: "Unser Cyberpunk-Jump-’n’-Run ByteRunner läuft jetzt auf einer eigenen Adresse. „Unsere bevorzugten Skills“ heißen ab sofort Gildenwissen, und die Bereiche haben neue Hintergrundbilder.",
        image: "./assets/img/minigames/byterunner.webp",
        href: "#minigames",
    },
    {
        date: "2026-12-07",
        title: "Neu: Vorstellungsrunde",
        text: "Stellt euch der Gilde vor, erzählt von euren Hobbys und teilt Links, zum Beispiel zu eurem Modellbau. Dazu gibt es Avatare zur Auswahl oder ein eigenes Bild.",
        image: "./assets/img/news/neue-mitglieder.webp",
        href: "#vorstellungen",
    },
    {
        date: "2026-11-29",
        title: "Passwort vergessen und schnellerer Start",
        text: "Im Login-Fenster könnt ihr euer Passwort per E-Mail zurücksetzen. Die Seite lädt jetzt schneller und prüft eure Eingaben genauer.",
        image: "./assets/img/hero/hero-castle.webp",
    },
    {
        date: "2026-11-28",
        title: "Taktikkarten: Vorwelle für Lager",
        text: "Im Karten-Editor lässt sich jetzt eine Vorwelle eintragen: ein General mit wenigen Einheiten, der vor dem Angriffs-General losgeht, um Verluste zu senken.",
        image: "./assets/img/tactic/rahmen-klein.webp",
        href: "#member-cards",
    },
    {
        date: "2026-11-25",
        title: "Karten-Editor mit 96 Vorlagen",
        text: "Wählt euer Abenteuer aus der Liste und setzt Lager, Positionen, Linien und Beschriftungen (A, FK, L) direkt auf die Karte. Dazu gibt es die Fernkampf-Liste als Vorschläge.",
        image: "./assets/img/tactic/rahmen-klein.webp",
        href: "#member-cards",
    },
    {
        date: "2026-11-24",
        title: "Taktikkarten hochladen und teilen",
        text: "Eigene Taktikkarten mit Generälen, Einheiten pro Lager (inklusive Verluste), Besonderheiten und Tipps. Neue Karten gibt der Gildenleiter frei.",
        image: "./assets/img/news/gilden-expedition.webp",
        href: "#member-cards",
    },
    {
        date: "2026-11-23",
        title: "Gildenwissen: bevorzugte Skills",
        text: "Speichert eure Skillungen für Generäle, Entdecker und Geologen und seht, wie andere Mitglieder skillen.",
        image: "./assets/img/skills/generaele.webp",
        href: "#gildenwissen",
    },
    {
        date: "2026-11-17",
        title: "Neue Startseite und Kampfsimulator auf eigener Adresse",
        text: "Die Startseite zeigt jetzt Gildengeschichte, Franjo und unser Team. Der Kampfsimulator NEONFRONT zieht auf eine eigene Subdomain um.",
        image: "./assets/img/minigames/neonfront.webp",
        href: "#kampfsimulator",
    },
    {
        date: "2026-11-06",
        title: "Ehrung für Franjo",
        text: "Unser Gilden-Opa und Gründer bekommt im Mitgliederbereich seinen Ehrenplatz, mit einem Blick auf sein Hobby.",
        image: "./assets/img/franjo/franjo.webp",
        href: "#member-tribute",
    },
    {
        date: "2026-11-05",
        title: "Abenteuer Karten, Generäle, Entdecker und Mini Games",
        text: "Karten nach Kategorien mit Großansicht und Download, alle Generäle und Entdecker mit Suche sowie unsere eigenen Mini Games.",
        image: "./assets/img/news/bauettbewerb.webp",
        href: "#minigames",
    },
];
