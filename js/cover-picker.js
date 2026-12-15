import { OL_URL, OL_SEARCH_URL } from './config.js';
import { el, plural } from './helpers.js';
import { coverUrl, validCover } from './covers.js';

export const WORK_KEY = /^\/works\/OL\d+W$/;

const bookForm = document.querySelector('#book-form');
const titleInput = bookForm.elements.title;
const coverPick = bookForm.querySelector('.cover-pick');
const coverThumb = coverPick.querySelector('.cover-pick-thumb');
const coverLabel = coverPick.querySelector('.cover-pick-label');
const coversButton = document.querySelector('#show-covers');
const removeCoverButton = document.querySelector('#remove-cover');
const coverHint = document.querySelector('#cover-hint');
const coverChoice = document.querySelector('#cover-choice');
const coverGrid = coverChoice.querySelector('.cover-grid');

let coversController;
let coversWorkKey = '';

export function setCover(id) {
    bookForm.elements.cover_id.value = id || '';
    coverThumb.hidden = !id;
    coverThumb.style.backgroundImage = id ? `url("${coverUrl(id, 'S')}")` : '';
    coverLabel.textContent = id ? 'Okładka' : 'Bez okładki';
    coversButton.textContent = id ? 'Inne okładki' : 'Wybierz okładkę';
    removeCoverButton.hidden = !id;
}

export function closeCovers() {
    coversController?.abort();
    coverChoice.hidden = true;
    coverGrid.replaceChildren();
    coverHint.textContent = '';
    coversButton.setAttribute('aria-expanded', 'false');
}

async function findWork(signal) {
    const known = bookForm.elements.work_key.value;
    if (known) return { key: known };
    const author = bookForm.elements.author_id.selectedOptions[0];
    const params = new URLSearchParams({
        q: titleInput.value.trim(),
        author: author.textContent,
        fields: 'key,title',
        limit: 1,
    });
    const response = await fetch(`${OL_SEARCH_URL}?${params}`, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const [doc] = (await response.json()).docs;
    return doc && WORK_KEY.test(doc.key) ? doc : null;
}

function editionCovers(entries, current) {
    const covers = new Map();
    entries.forEach((edition) => {
        const polish = (edition.languages || []).some((language) => language.key === '/languages/pol');
        const year = Number(String(edition.publish_date || '').match(/\d{4}/)?.[0]) || null;
        (edition.covers || []).forEach((id) => {
            if (validCover(id) && !covers.has(id)) covers.set(id, { id, polish, year });
        });
    });
    if (validCover(current) && !covers.has(current)) covers.set(current, { id: current, polish: false, year: null });
    const rank = (cover) => (cover.id === current ? 2 : 0) + (cover.polish ? 1 : 0);
    return [...covers.values()].sort((a, b) => rank(b) - rank(a) || (b.year || 0) - (a.year || 0));
}

function coverOption(cover, current) {
    const option = el('label', undefined, 'cover-option');
    const input = el('input', undefined, 'visually-hidden');
    input.type = 'radio';
    input.name = 'cover_choice';
    input.value = cover.id;
    input.checked = cover.id === current;
    const img = el('img');
    img.src = coverUrl(cover.id);
    img.alt = '';
    img.loading = 'lazy';
    img.width = 180;
    img.height = 270;
    img.addEventListener('load', () => {
        if (img.naturalWidth < 2) option.remove();
    });
    img.addEventListener('error', () => option.remove());
    option.append(input, img);
    if (cover.id === current) {
        option.append(el('span', 'obecna', 'cover-option-tag'));
    } else if (cover.polish) {
        option.append(el('span', 'polskie', 'cover-option-tag'));
    }
    option.append(el('span', cover.year ? String(cover.year) : 'rok nieznany'));
    return option;
}

async function showCovers() {
    const known = bookForm.elements.work_key.value;
    if (!known && (!titleInput.value.trim() || !bookForm.elements.author_id.value)) {
        coverHint.textContent = 'Wpisz tytuł i wybierz autora, żeby wyszukać okładki.';
        return;
    }
    coversController = new AbortController();
    const { signal } = coversController;
    coversButton.setAttribute('aria-expanded', 'true');
    coverHint.textContent = 'Szukam okładek w Open Library…';
    try {
        const work = await findWork(signal);
        if (!work) {
            coverHint.textContent = 'Nie znaleziono tej książki w Open Library.';
            return;
        }
        const response = await fetch(`${OL_URL}${work.key}/editions.json?limit=100`, { signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        const current = Number(bookForm.elements.cover_id.value);
        const covers = editionCovers(data.entries, current);
        coversWorkKey = work.key;
        if (covers.length === 0) {
            coverHint.textContent = 'Open Library nie ma okładek wydań tej książki.';
            return;
        }
        coverGrid.replaceChildren(...covers.map((cover) => coverOption(cover, current)));
        coverChoice.hidden = false;
        const polish = covers.filter((cover) => cover.polish).length;
        const found = work.title ? `Znaleziono w Open Library: „${work.title}”. ` : '';
        coverHint.textContent = `${found}${covers.length} ${plural(covers.length, 'okładka', 'okładki', 'okładek')} · polskie wydania: ${polish}.`;
    } catch (error) {
        if (error.name === 'AbortError') return;
        console.error(error);
        coverHint.textContent = 'Nie udało się pobrać okładek. Spróbuj ponownie później.';
    } finally {
        coversButton.setAttribute('aria-expanded', String(!coverChoice.hidden));
    }
}

coversButton.addEventListener('click', () => {
    if (coversButton.getAttribute('aria-expanded') === 'true') {
        closeCovers();
    } else {
        showCovers();
    }
});

coverGrid.addEventListener('change', (event) => {
    setCover(Number(event.target.value));
    bookForm.elements.work_key.value = coversWorkKey;
});

bookForm.elements.author_id.addEventListener('change', closeCovers);

removeCoverButton.addEventListener('click', () => {
    setCover(null);
    closeCovers();
    coversButton.focus();
});

titleInput.addEventListener('input', closeCovers);
