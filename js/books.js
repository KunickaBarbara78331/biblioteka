import { PAGE_SIZE } from './config.js';
import { el, normalize } from './helpers.js';
import { apiWithCount } from './api.js';
import { state, SORTS, saveStateToUrl, pageCount } from './state.js';
import { SHELVES, marks, bookMarks, toggleMark } from './shelves.js';
import { bookCover } from './covers.js';
import { pagination, renderPagination, renderRangeInfo } from './pagination.js';

const booksSection = document.querySelector('#books-section');
const booksStatus = document.querySelector('#books-status');
const hero = document.querySelector('#hero');
export const booksList = document.querySelector('#books-list');

let booksController;
let currentBooks = new Map();
let booksView = localStorage.getItem('booksView') === 'list' ? 'list' : 'grid';

function updateHero() {
    hero.hidden = Boolean(state.shelf !== 'all' || state.authorId || state.search || state.page > 1);
}

export function bookById(id) {
    return currentBooks.get(id);
}

export function showBooksView() {
    booksList.className = `books ${booksView}`;
    document.querySelectorAll('.view-switch button').forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.view === booksView));
    });
}

function actionButton(label, action, id) {
    const button = el('button', label, `menu-item ${action}`);
    button.type = 'button';
    button.dataset.action = action;
    button.dataset.id = id;
    return button;
}

function bookMenu(book) {
    const more = el('button', '\u22EE', 'more');
    more.type = 'button';
    more.dataset.action = 'menu';
    more.setAttribute('aria-expanded', 'false');
    more.setAttribute('aria-label', `Akcje: ${book.title}`);
    const menu = el('div', undefined, 'menu');
    menu.hidden = true;
    menu.append(actionButton('Edytuj', 'edit', book.id), actionButton('Usuń', 'delete', book.id));
    const actions = el('div', undefined, 'book-actions signed-in-only');
    actions.append(more, menu);
    return actions;
}

function renderBooks(books) {
    currentBooks = new Map(books.map((book) => [book.id, book]));
    booksList.replaceChildren(...books.map((book) => {
        const text = el('div', undefined, 'book-text');
        text.append(el('h3', book.title, 'book-title'), el('p', `${book.authors.name} · ${book.year}`, 'book-sub'));
        const meta = el('div', undefined, 'book-meta');
        meta.append(text, bookMarks(book), bookMenu(book));
        const li = el('li', undefined, 'book');
        li.append(bookCover(book), meta);
        return li;
    }));
}

export function closeMenus() {
    booksList.querySelectorAll('.more[aria-expanded="true"]').forEach((more) => {
        more.setAttribute('aria-expanded', 'false');
        more.nextElementSibling.hidden = true;
    });
}

function buildBooksQuery() {
    const params = new URLSearchParams({
        select: '*,authors(name)',
        order: SORTS[state.sort],
        limit: PAGE_SIZE,
        offset: (state.page - 1) * PAGE_SIZE,
    });
    if (state.authorId) {
        params.set('author_id', `eq.${state.authorId}`);
    }
    if (state.shelf !== 'all') {
        params.set('id', `in.(${[...marks[state.shelf]].join(',')})`);
    }
    if (state.search) {
        params.set('title_search', `like.*${normalize(state.search)}*`);
    }
    return `books?${params}`;
}

export async function loadBooks() {
    if (booksController) booksController.abort();
    booksController = new AbortController();
    updateHero();
    booksStatus.hidden = false;
    booksStatus.classList.remove('error');
    booksStatus.textContent = 'Ładowanie książek…';
    booksSection.setAttribute('aria-busy', 'true');
    try {
        const { rows, total } = await apiWithCount(buildBooksQuery(), booksController.signal);
        state.total = total;
        if (state.page > pageCount()) {
            state.page = pageCount();
            saveStateToUrl('replace');
            return loadBooks();
        }
        renderBooks(rows);
        renderRangeInfo();
        renderPagination();
        if (total === 0) {
            const shelfEmpty = state.shelf !== 'all' && marks[state.shelf].size === 0;
            booksStatus.textContent = shelfEmpty ? SHELVES[state.shelf].empty : 'Brak książek spełniających kryteria.';
        } else {
            booksStatus.hidden = true;
        }
    } catch (error) {
        if (error.name === 'AbortError') return;
        console.error(error);
        booksStatus.textContent = 'Nie udało się pobrać książek.';
        booksStatus.classList.add('error');
    } finally {
        booksSection.removeAttribute('aria-busy');
    }
}

pagination.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-page]');
    if (!link) return;
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    state.page = Number(link.dataset.page);
    saveStateToUrl('push');
    loadBooks();
    booksSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

booksList.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    if (button.dataset.action === 'menu') {
        const wasOpen = button.getAttribute('aria-expanded') === 'true';
        closeMenus();
        if (!wasOpen) {
            button.setAttribute('aria-expanded', 'true');
            button.nextElementSibling.hidden = false;
            button.nextElementSibling.querySelector('button').focus();
        }
        return;
    }
    if (button.dataset.action === 'mark') toggleMark(button);
});

document.addEventListener('click', (event) => {
    if (!event.target.closest('.book-actions')) closeMenus();
});

document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const open = booksList.querySelector('.more[aria-expanded="true"]');
    if (!open) return;
    closeMenus();
    open.focus();
});

document.querySelector('.view-switch').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-view]');
    if (!button) return;
    booksView = button.dataset.view;
    localStorage.setItem('booksView', booksView);
    showBooksView();
});
