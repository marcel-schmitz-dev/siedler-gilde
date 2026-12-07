import { NEWS } from "./data/news.js";
import type { NewsItem } from "./data/news.js";
import { esc } from "./dom.js";

// ==================================================
// AKTUELLE INFOS (Dashboard) UND UNTERSEITE "NEUIGKEITEN" (#neuigkeiten)
// ==================================================

export const NEWS_HASH = "neuigkeiten";

function formatDate(date: string): string {
    return new Date(date).toLocaleDateString("de-DE", { day: "2-digit", month: "short", year: "numeric" });
}

function itemHtml(item: NewsItem): string {
    const inner = `
        <img src="${esc(item.image)}" alt="" loading="lazy" />
        <div>
            <time datetime="${item.date}">${formatDate(item.date)}</time>
            <h3>${esc(item.title)}</h3>
            <p>${esc(item.text)}</p>
        </div>
        ${item.href ? `<svg class="icon"><use href="#i-chevron" /></svg>` : ""}`;

    return item.href
        ? `<li><a href="${esc(item.href)}" class="member-news__item">${inner}</a></li>`
        : `<li><div class="member-news__item member-news__item--plain">${inner}</div></li>`;
}

export function renderNewsTeaser(target: HTMLElement, count = 4): void {
    target.innerHTML = NEWS.slice(0, count).map(itemHtml).join("");
}

export function renderNewsPage(root: HTMLElement): void {
    root.innerHTML = `
        <a href="#member-area" class="view-back">← Zurück zum Mitgliederbereich</a>

        <div class="view-title">
            <svg class="member-panel__icon"><use href="#i-news" /></svg>
            <div>
                <h2>Neuigkeiten</h2>
                <p>Alle Updates der Gilden-Website, das Neueste steht oben.</p>
            </div>
        </div>

        <section class="member-panel">
            <ul class="member-news">${NEWS.map(itemHtml).join("")}</ul>
        </section>
    `;
}
