import { OL_SEARCH_URL } from './config.js';
import { el, normalize } from './helpers.js';
import { api } from './api.js';
import { setFormMessage } from './ui.js';
import { coverUrl, validCover } from './covers.js';
import { WORK_KEY, setCover, closeCovers } from './cover-picker.js';

const bookForm = document.querySelector('#book-form');
const titleInput = bookForm.elements.title;
const titleHint = document.querySelector('#book-title-hint');
const hintText = titleHint.textContent;
const olList = document.querySelector('#ol-list');

let suggestions = [];
let activeIndex = -1;
let suggestTimer;
let suggestController;

export function closeSuggestions() {
    clearTimeout(suggestTimer);
    suggestController?.abort();
    suggestions = [];
    activeIndex = -1;
    olList.hidden = true;
    olList.replaceChildren();
    titleInput.setAttribute('aria-expanded', 'false');
    titleInput.removeAttribute('aria-activedescendant');
    titleHint.textContent = hintText;
}

function suggestionOption(doc, index) {
    const option = el('li', undefined, 'ol-option');
    option.id = `ol-option-${index}`;
    option.dataset.index = index;
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');
    const thumb = el('span', undefined, 'ol-thumb');
    if (validCover(doc.cover_i)) {
        const img = el('img');
        img.src = coverUrl(doc.cover_i, 'S');
        img.alt = '';
        img.width = 36;
        img.height = 54;
        thumb.append(img);
    }
    const author = doc.author_name ? doc.author_name[0] : 'autor nieznany';
    const text = el('span', undefined, 'ol-text');
    text.append(
        el('span', doc.title, 'ol-title'),
        el('span', [author, doc.first_publish_year].filter(Boolean).join(' · '), 'ol-sub'),
    );
    if (doc.owned) text.append(el('span', 'w katalogu', 'ol-owned'));
    option.append(thumb, text);
    return option;
}

function showSuggestions(docs) {
    closeSuggestions();
    if (docs.length === 0) {
        titleHint.textContent = 'Brak podpowiedzi w Open Library. Możesz wpisać dane ręcznie.';
        return;
    }
    suggestions = docs;
    olList.append(...docs.map(suggestionOption));
    olList.hidden = false;
    titleInput.setAttribute('aria-expanded', 'true');
    const word = docs.length === 1 ? 'podpowiedź' : 'podpowiedzi';
    titleHint.textContent = `${docs.length} ${word} z Open Library: wybierz strzałkami i Enterem albo kliknij.`;
}

function olQuery(text) {
    const words = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    if (words.length === 0) return '';
    const last = words.pop();
    return [...words.map((word) => `title:${word}`), `(title:${last} OR title:${last}*)`].join(' AND ');
}

function findAuthor(doc) {
    const name = doc.author_name ? doc.author_name[0] : '';
    return [...bookForm.elements.author_id.options].find((option) => {
        return option.value && normalize(option.textContent) === normalize(name);
    });
}

async function markOwned(docs, signal) {
    const authorIds = new Set(docs.map((doc) => findAuthor(doc)?.value).filter(Boolean));
    if (authorIds.size === 0) return;
    const rows = await api(`books?select=id,author_id,title_search&author_id=in.(${[...authorIds].join(',')})`, { signal });
    const editId = Number(bookForm.dataset.editId);
    const owned = new Set(rows.filter((row) => row.id !== editId).map((row) => `${row.author_id}|${row.title_search}`));
    docs.forEach((doc) => {
        doc.owned = owned.has(`${findAuthor(doc)?.value}|${normalize(doc.title)}`);
    });
}

async function fetchSuggestions(query) {
    suggestController = new AbortController();
    const params = new URLSearchParams({
        q: query,
        fields: 'key,title,author_name,first_publish_year,cover_i',
        limit: 6,
    });
    titleHint.textContent = 'Szukam w Open Library…';
    try {
        const response = await fetch(`${OL_SEARCH_URL}?${params}`, { signal: suggestController.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        await markOwned(data.docs, suggestController.signal);
        showSuggestions(data.docs);
    } catch (error) {
        if (error.name === 'AbortError') return;
        console.error(error);
        titleHint.textContent = 'Nie udało się pobrać podpowiedzi. Możesz wpisać dane ręcznie.';
    }
}

function setActive(index) {
    const options = olList.querySelectorAll('[role="option"]');
    activeIndex = index;
    options.forEach((option, i) => option.setAttribute('aria-selected', String(i === index)));
    titleInput.setAttribute('aria-activedescendant', options[index].id);
    options[index].scrollIntoView({ block: 'nearest' });
}

function pickSuggestion(index) {
    const doc = suggestions[index];
    titleInput.value = doc.title;
    if (doc.first_publish_year) bookForm.elements.year.value = doc.first_publish_year;
    if (validCover(doc.cover_i)) setCover(doc.cover_i);
    bookForm.elements.work_key.value = WORK_KEY.test(doc.key) ? doc.key : '';
    closeCovers();
    const authorName = doc.author_name ? doc.author_name[0] : '';
    const author = findAuthor(doc);
    if (author) bookForm.elements.author_id.value = author.value;
    closeSuggestions();
    let message = 'Uzupełniono dane z Open Library. Sprawdź je i zapisz.';
    if (doc.owned) {
        message = 'Ta książka już jest w katalogu. Wybierz inną podpowiedź albo zamknij okno.';
    } else if (!author && authorName) {
        message = `Uzupełniono dane z Open Library. Autora „${authorName}” nie ma w katalogu: wybierz innego albo najpierw go dodaj.`;
    }
    setFormMessage(bookForm, message, doc.owned);
}

titleInput.addEventListener('input', () => {
    closeSuggestions();
    const query = olQuery(titleInput.value);
    if (titleInput.value.trim().length < 3 || !query) return;
    suggestTimer = setTimeout(() => fetchSuggestions(query), 400);
});

titleInput.addEventListener('keydown', (event) => {
    if (olList.hidden) return;
    const last = suggestions.length - 1;
    if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActive(activeIndex >= last ? 0 : activeIndex + 1);
    } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActive(activeIndex <= 0 ? last : activeIndex - 1);
    } else if (event.key === 'Enter' && activeIndex >= 0) {
        event.preventDefault();
        pickSuggestion(activeIndex);
    } else if (event.key === 'Escape') {
        event.preventDefault();
        closeSuggestions();
    }
});

titleInput.addEventListener('blur', closeSuggestions);

olList.addEventListener('mousedown', (event) => event.preventDefault());

olList.addEventListener('click', (event) => {
    const option = event.target.closest('[role="option"]');
    if (option) pickSuggestion(Number(option.dataset.index));
});
