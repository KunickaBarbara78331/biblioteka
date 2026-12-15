import { state, saveStateToUrl } from './state.js';
import { loadBooks } from './books.js';

const titleSearch = document.querySelector('#title-search');
const sortSelect = document.querySelector('#sort-select');
const shelfSwitch = document.querySelector('.shelf-switch');

let searchTimer;

function showShelf() {
    shelfSwitch.querySelectorAll('button').forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.shelf === state.shelf));
    });
}

export function syncControls() {
    titleSearch.value = state.search;
    sortSelect.value = state.sort;
    showShelf();
}

shelfSwitch.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-shelf]');
    if (!button) return;
    state.shelf = button.dataset.shelf;
    state.page = 1;
    saveStateToUrl('push');
    showShelf();
    loadBooks();
});

sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    state.page = 1;
    saveStateToUrl('push');
    loadBooks();
});

titleSearch.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        state.search = titleSearch.value.trim();
        state.page = 1;
        saveStateToUrl('replace');
        loadBooks();
    }, 300);
});
