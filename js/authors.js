import { el } from './helpers.js';
import { api } from './api.js';
import { state, saveStateToUrl } from './state.js';
import { coverUrl, bookCover } from './covers.js';
import { loadBooks } from './books.js';

const statusBox = document.querySelector('#status');
export const detailsSection = document.querySelector('#author-details');

export let currentAuthor = null;

function authorItem(name, id, count) {
    const button = el('button', undefined, 'author-link');
    button.type = 'button';
    button.dataset.id = id;
    button.append(el('span', name), el('span', count, 'count'));
    const li = el('li');
    li.append(button);
    return li;
}

function countBooks(authors) {
    return authors.reduce((sum, author) => sum + author.books[0].count, 0);
}

function renderStats(authors) {
    document.querySelector('#stat-books').textContent = countBooks(authors);
    document.querySelector('#stat-authors').textContent = authors.length;
}

function renderAuthors(authors) {
    const total = countBooks(authors);
    document.querySelector('#authors-list').replaceChildren(
        authorItem('Wszyscy autorzy', '', total),
        ...authors.map((author) => authorItem(author.name, String(author.id), author.books[0].count)),
    );
    markActiveAuthor();
}

function markActiveAuthor() {
    document.querySelectorAll('#authors-list .author-link').forEach((button) => {
        if (button.dataset.id === state.authorId) {
            button.setAttribute('aria-current', 'true');
        } else {
            button.removeAttribute('aria-current');
        }
    });
}

function renderAuthorOptions(select, authors, placeholder) {
    const first = el('option', placeholder);
    first.value = '';
    select.replaceChildren(first);
    authors.forEach((author) => {
        const option = el('option', author.name);
        option.value = author.id;
        select.append(option);
    });
}

export async function showAuthor(id) {
    try {
        const result = await api(`authors?id=eq.${id}&select=id,name,country,books(title,cover_id,year)&books.order=year`);
        const author = result[0];
        if (!author) {
            detailsSection.hidden = true;
            return;
        }
        currentAuthor = author;
        const withCovers = author.books.filter((book) => book.cover_id);
        const backdrop = detailsSection.querySelector('.author-backdrop');
        backdrop.style.backgroundImage = withCovers.length ? `url("${coverUrl(withCovers[0].cover_id)}")` : 'none';
        document.querySelector('#author-covers').replaceChildren(...withCovers.slice(0, 3).map(bookCover));
        document.querySelector('#author-name').textContent = author.name;
        const count = `książek: ${author.books.length}`;
        document.querySelector('#author-country').textContent = author.country ? `${author.country} · ${count}` : count;
        detailsSection.hidden = false;
    } catch (error) {
        console.error(error);
        alert('Nie udało się pobrać szczegółów autora.');
    }
}

export function showSelectedAuthor() {
    markActiveAuthor();
    if (state.authorId) {
        showAuthor(state.authorId);
    } else {
        detailsSection.hidden = true;
    }
}

export function selectAuthor(id) {
    state.authorId = id;
    state.page = 1;
    saveStateToUrl('push');
    showSelectedAuthor();
    loadBooks();
}

export async function loadAuthors() {
    try {
        const authors = await api('authors?select=id,name,country,books(count)&order=name');
        renderAuthors(authors);
        renderStats(authors);
        renderAuthorOptions(document.querySelector('#book-author-input'), authors, 'Wybierz autora');
        statusBox.hidden = true;
    } catch (error) {
        console.error(error);
        statusBox.textContent = 'Nie udało się pobrać danych. Sprawdź połączenie i odśwież stronę.';
        statusBox.classList.add('error');
    }
}

document.querySelector('#authors-list').addEventListener('click', (event) => {
    const button = event.target.closest('.author-link');
    if (!button) return;
    selectAuthor(button.dataset.id);
});
