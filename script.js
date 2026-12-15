const SUPABASE_URL = 'https://voenyndftucojhgpxzpa.supabase.co';
const SUPABASE_KEY = 'sb_publishable__4IsVk_C8Dp5ETosHg1oFQ_hzIHn_dZ';
const PAGE_SIZE = 20;

const statusBox = document.querySelector('#status');
const booksSection = document.querySelector('#books-section');
const booksStatus = document.querySelector('#books-status');
const titleSearch = document.querySelector('#title-search');
const sortSelect = document.querySelector('#sort-select');
const rangeInfo = document.querySelector('#range-info');
const pagination = document.querySelector('#pagination');

const SHELVES = {
    favorites: {
        label: 'Ulubiona',
        icon: '\u2665',
        empty: 'Nie masz jeszcze ulubionych. Kliknij \u2665 przy książce, żeby ją dodać.',
    },
    read: {
        label: 'Przeczytana',
        icon: '\u2713',
        empty: 'Nie masz jeszcze przeczytanych. Kliknij \u2713 przy książce, żeby ją oznaczyć.',
    },
};

function loadMarks(name) {
    try {
        const ids = JSON.parse(localStorage.getItem(`biblioteka.${name}`));
        return new Set(Array.isArray(ids) ? ids.filter(Number.isInteger) : []);
    } catch {
        return new Set();
    }
}

function saveMarks(name) {
    localStorage.setItem(`biblioteka.${name}`, JSON.stringify([...marks[name]]));
}

const marks = {
    favorites: loadMarks('favorites'),
    read: loadMarks('read'),
};

const state = {
    authorId: '',
    search: '',
    shelf: 'all',
    sort: 'title',
    page: 1,
    total: 0,
};

const SORTS = {
    title: 'title,id',
    'title-desc': 'title.desc,id',
    'year-desc': 'year.desc.nullslast,title,id',
    year: 'year.asc.nullslast,title,id',
    added: 'id.desc',
};

let booksController;

function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

async function request(path, options = {}) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
        signal: options.signal,
        headers: { apikey: SUPABASE_KEY, ...options.headers },
    });
    const allowed = options.allowStatus || [];
    if (!response.ok && !allowed.includes(response.status)) {
        throw new Error(`HTTP ${response.status}`);
    }
    return response;
}

async function api(path, options) {
    const response = await request(path, options);
    return response.json();
}

async function apiWithCount(path, signal) {
    const response = await request(path, {
        signal,
        headers: { Prefer: 'count=exact' },
        allowStatus: [416],
    });
    const range = response.headers.get('Content-Range');
    const total = Number(range.split('/')[1]);
    const rows = response.status === 416 ? [] : await response.json();
    return { rows, total };
}

function showErrors(form, errors) {
    form.querySelectorAll('[data-error-for]').forEach((box) => {
        const field = box.dataset.errorFor;
        const message = errors[field] || '';
        box.textContent = message;
        form.elements[field].setAttribute('aria-invalid', message ? 'true' : 'false');
    });
    const firstField = Object.keys(errors)[0];
    if (firstField) form.elements[firstField].focus();
}

function setFormMessage(form, text, isError) {
    const box = form.querySelector('.form-message');
    box.textContent = text;
    box.classList.toggle('error', Boolean(isError));
}

function startEdit(form, id, values, title) {
    form.dataset.editId = id;
    Object.entries(values).forEach(([name, value]) => {
        form.elements[name].value = value ?? '';
    });
    form.querySelector('h3').textContent = title;
    form.querySelector('button[type="submit"]').textContent = 'Zapisz zmiany';
    openForm(form);
}

function openForm(form) {
    showErrors(form, {});
    setFormMessage(form, '');
    form.closest('dialog').showModal();
    form.querySelector('input, select').focus();
}

const toastBox = document.querySelector('#toast');
let toastTimer;

function toast(text, type = 'success') {
    toastBox.textContent = text;
    toastBox.className = `toast ${type}`;
    toastBox.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toastBox.hidden = true;
    }, 4000);
}

function startAdd(form) {
    delete form.dataset.editId;
    form.reset();
    form.querySelector('h3').textContent = form.dataset.title;
    form.querySelector('button[type="submit"]').textContent = form.dataset.title;
    openForm(form);
}

function validateAuthor(data) {
    const errors = {};
    if (data.name.length < 2) {
        errors.name = 'Podaj imię i nazwisko (co najmniej 2 znaki).';
    } else if (data.name.length > 100) {
        errors.name = 'Imię i nazwisko może mieć najwyżej 100 znaków.';
    }
    if (data.country.length > 60) {
        errors.country = 'Nazwa kraju może mieć najwyżej 60 znaków.';
    }

    return errors;
}

function validateBook(data) {
    const errors = {};
    if (data.title.length < 2) {
        errors.title = 'Podaj tytuł (co najmniej 2 znaki).';
    } else if (data.title.length > 200) {
        errors.title = 'Tytuł może mieć najwyżej 200 znaków.';
    }
    const currentYear = new Date().getFullYear();
    if (data.year === 0) {
        errors.year = 'Podaj rok wydania.';
    } else if (!Number.isInteger(data.year) || data.year < 1 || data.year > currentYear) {
        errors.year = `Rok wydania musi być liczbą całkowitą między 1 a ${currentYear}.`;
    }
    if (!data.author_id) {
        errors.author_id = 'Wybierz autora.';
    }

    return errors;
}

async function apiSend(path, method, body) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
        method,
        headers: {
            apikey: SUPABASE_KEY,
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
        const details = await response.json().catch(() => ({}));
        const error = new Error(details.message || `HTTP ${response.status}`);
        error.status = response.status;
        error.code = details.code;
        throw error;
    }
    return response.status === 204 ? null : response.json();
}

function readStateFromUrl() {
    const params = new URLSearchParams(window.location.search);
    state.authorId = params.get('author') || '';
    state.search = params.get('q') || '';
    const shelf = params.get('shelf');
    state.shelf = Object.hasOwn(SHELVES, shelf) ? shelf : 'all';
    const sort = params.get('sort');
    state.sort = Object.hasOwn(SORTS, sort) ? sort : 'title';
    state.page = Math.max(1, parseInt(params.get('page'), 10) || 1);
}

function urlFor(page) {
    const params = new URLSearchParams();
    if (state.authorId) params.set('author', state.authorId);
    if (state.search) params.set('q', state.search);
    if (state.shelf !== 'all') params.set('shelf', state.shelf);
    if (state.sort !== 'title') params.set('sort', state.sort);
    if (page > 1) params.set('page', page);
    const query = params.toString();
    return query ? `?${query}` : window.location.pathname;
}

function saveStateToUrl(mode) {
    const url = urlFor(state.page);
    if (mode === 'push') {
        history.pushState(null, '', url);
    } else {
        history.replaceState(null, '', url);
    }
}

function syncControls() {
    titleSearch.value = state.search;
    sortSelect.value = state.sort;
    showShelf();
}

function pageCount() {
    return Math.max(1, Math.ceil(state.total / PAGE_SIZE));
}

function pageItems(current, pages) {
    if (pages <= 7) {
        return Array.from({ length: pages }, (_, i) => i + 1);
    }
    let left = Math.max(2, current - 1);
    let right = Math.min(pages - 1, current + 1);
    if (current <= 4) {
        left = 2;
        right = 5;
    } else if (current >= pages - 3) {
        left = pages - 4;
        right = pages - 1;
    }
    const items = [1];
    if (left > 2) items.push('…');
    for (let i = left; i <= right; i++) items.push(i);
    if (right < pages - 1) items.push('…');
    items.push(pages);
    return items;
}

function pageLink(label, page, ariaLabel) {
    const li = el('li');
    const pages = pageCount();
    if (page < 1 || page > pages) {
        const span = el('span', label, 'disabled');
        span.setAttribute('aria-disabled', 'true');
        li.append(span);
        return li;
    }
    const a = el('a', label);
    a.href = urlFor(page);
    a.dataset.page = page;
    if (ariaLabel) a.setAttribute('aria-label', ariaLabel);
    if (page === state.page && !ariaLabel) a.setAttribute('aria-current', 'page');
    li.append(a);
    return li;
}

function renderPagination() {
    pagination.replaceChildren();
    const pages = pageCount();
    if (pages <= 1) return;
    pagination.append(pageLink('‹', state.page - 1, 'Poprzednia strona'));
    pageItems(state.page, pages).forEach((item) => {
        pagination.append(item === '…' ? el('li', '…', 'gap') : pageLink(String(item), item));
    });
    pagination.append(pageLink('›', state.page + 1, 'Następna strona'));
}

function renderRangeInfo() {
    if (state.total === 0) {
        rangeInfo.textContent = '';
        return;
    }
    const from = (state.page - 1) * PAGE_SIZE + 1;
    const to = Math.min(state.page * PAGE_SIZE, state.total);
    rangeInfo.textContent = `Książki ${from}-${to} z ${state.total}`;
}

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

const detailsSection = document.querySelector('#author-details');
let currentAuthor = null;

async function showAuthor(id) {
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

function showSelectedAuthor() {
    markActiveAuthor();
    if (state.authorId) {
        showAuthor(state.authorId);
    } else {
        detailsSection.hidden = true;
    }
}

function selectAuthor(id) {
    state.authorId = id;
    state.page = 1;
    saveStateToUrl('push');
    showSelectedAuthor();
    loadBooks();
}

const hero = document.querySelector('#hero');

function updateHero() {
    hero.hidden = Boolean(state.shelf !== 'all' || state.authorId || state.search || state.page > 1);
}

async function randomBooks(count) {
    const filter = 'cover_id=not.is.null';
    const { total } = await apiWithCount(`books?select=id&${filter}&limit=1`);
    const offsets = new Set();
    while (offsets.size < Math.min(count, total)) {
        offsets.add(Math.floor(Math.random() * total));
    }
    const results = await Promise.all([...offsets].map((offset) =>
        api(`books?select=id,title,year,cover_id,author_id,authors(name)&${filter}&order=id&limit=1&offset=${offset}`)));
    return results.map((rows) => rows[0]);
}

function showRandomBook(book) {
    const more = el('button', `Więcej: ${book.authors.name}`, 'link-button');
    more.type = 'button';
    more.addEventListener('click', () => selectAuthor(String(book.author_id)));
    const text = el('div');
    text.append(el('p', 'Może dziś', 'eyebrow'), el('h3', book.title), el('p', `${book.authors.name} · ${book.year}`, 'muted'), more);
    const box = document.querySelector('#random-result');
    box.replaceChildren(bookCover(book), text);
    box.hidden = false;
}

async function loadHero() {
    try {
        const [fanBooks, oldest] = await Promise.all([
            randomBooks(5),
            api('books?select=year&year=not.is.null&order=year.asc&limit=1'),
        ]);
        document.querySelector('#hero-fan').replaceChildren(...fanBooks.map(bookCover));
        document.querySelector('#stat-oldest').textContent = oldest[0]?.year ?? '-';
    } catch (error) {
        console.error(error);
    }
}

async function refreshAll() {
    await Promise.all([loadAuthors(), loadBooks()]);
    if (state.authorId) await showAuthor(state.authorId);
}

let currentBooks = new Map();
const booksList = document.querySelector('#books-list');
let booksView = localStorage.getItem('booksView') === 'list' ? 'list' : 'grid';

function showBooksView() {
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

function coverUrl(id, size = 'M') {
    return `https://covers.openlibrary.org/b/id/${id}-${size}.jpg`;
}

function bookCover(book) {
    const cover = el('div', undefined, 'cover');
    const fallback = el('span', book.title, 'cover-fallback');
    if (!book.cover_id) {
        cover.append(fallback);
        return cover;
    }
    const img = el('img');
    img.src = coverUrl(book.cover_id);
    img.alt = '';
    img.loading = 'lazy';
    img.width = 180;
    img.height = 270;
    img.addEventListener('error', () => img.replaceWith(fallback));
    cover.append(img);
    return cover;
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
    const actions = el('div', undefined, 'book-actions');
    actions.append(more, menu);
    return actions;
}

function markButton(book, name) {
    const shelf = SHELVES[name];
    const button = el('button', shelf.icon, 'mark');
    button.type = 'button';
    button.title = shelf.label;
    button.dataset.action = 'mark';
    button.dataset.shelf = name;
    button.dataset.id = book.id;
    button.setAttribute('aria-label', `${shelf.label}: ${book.title}`);
    button.setAttribute('aria-pressed', String(marks[name].has(book.id)));
    return button;
}

function bookMarks(book) {
    const box = el('div', undefined, 'marks');
    box.append(markButton(book, 'favorites'), markButton(book, 'read'));
    return box;
}

function toggleMark(button) {
    const name = button.dataset.shelf;
    const id = Number(button.dataset.id);
    if (marks[name].has(id)) {
        marks[name].delete(id);
    } else {
        marks[name].add(id);
    }
    saveMarks(name);
    button.setAttribute('aria-pressed', String(marks[name].has(id)));
}

function forgetBook(id) {
    Object.keys(marks).forEach((name) => {
        if (marks[name].delete(id)) saveMarks(name);
    });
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

function closeMenus() {
    booksList.querySelectorAll('.more[aria-expanded="true"]').forEach((more) => {
        more.setAttribute('aria-expanded', 'false');
        more.nextElementSibling.hidden = true;
    });
}

function normalize(text) {
    return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0142/g, 'l');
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

async function loadBooks() {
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

async function loadAuthors() {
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

let searchTimer;

const shelfSwitch = document.querySelector('.shelf-switch');

function showShelf() {
    shelfSwitch.querySelectorAll('button').forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.shelf === state.shelf));
    });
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

window.addEventListener('popstate', () => {
    readStateFromUrl();
    syncControls();
    showSelectedAuthor();
    loadBooks();
});

document.querySelector('#authors-list').addEventListener('click', (event) => {
    const button = event.target.closest('.author-link');
    if (!button) return;
    selectAuthor(button.dataset.id);
});

document.querySelector('#random-book').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
        const [book] = await randomBooks(1);
        if (book) showRandomBook(book);
    } catch (error) {
        console.error(error);
        alert('Nie udało się wylosować książki.');
    } finally {
        button.disabled = false;
    }
});

document.querySelector('#edit-author').addEventListener('click', () => {
    startEdit(authorForm, currentAuthor.id, {
        name: currentAuthor.name,
        country: currentAuthor.country,
    }, `Edytuj autora: ${currentAuthor.name}`);
});

document.querySelector('#delete-author').addEventListener('click', async () => {
    if (!confirm(`Usunąć autora „${currentAuthor.name}”?`)) return;
    try {
        await apiSend(`authors?id=eq.${currentAuthor.id}`, 'DELETE');
        detailsSection.hidden = true;
        if (state.authorId === String(currentAuthor.id)) {
            state.authorId = '';
            state.page = 1;
            saveStateToUrl('replace');
        }
        toast(`Usunięto autora: ${currentAuthor.name}.`, 'success');
        await refreshAll();
    } catch (error) {
        console.error(error);
        if (error.code === '23503') {
            toast('Nie można usunąć autora, który ma książki. Najpierw usuń je lub przypisz innemu autorowi.', 'error');
        } else {
            toast('Nie udało się usunąć autora. Spróbuj ponownie.', 'error');
        }
    }
});

const authorForm = document.querySelector('#author-form');
const bookForm = document.querySelector('#book-form');

document.addEventListener('click', (event) => {
    const opener = event.target.closest('[data-open]');
    if (!opener) return;
    const form = document.querySelector(`#${opener.dataset.open}`);
    startAdd(form);
    if (form === bookForm) {
        prepareBookForm(null);
        if (state.authorId) bookForm.elements.author_id.value = state.authorId;
    }
});

document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
        if (event.target === dialog || event.target.closest('[data-close]')) dialog.close();
    });
});

authorForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(authorForm);
    const data = {
        name: formData.get('name').trim(),
        country: formData.get('country').trim(),
    };
    const errors = validateAuthor(data);
    showErrors(authorForm, errors);
    if (Object.keys(errors).length > 0) return;

    const button = authorForm.querySelector('button[type="submit"]');
    button.disabled = true;
    setFormMessage(authorForm, 'Zapisywanie…');
    try {
        const editId = authorForm.dataset.editId;
        const payload = { name: data.name, country: data.country || null };
        const [saved] = editId
            ? await apiSend(`authors?id=eq.${editId}`, 'PATCH', payload)
            : await apiSend('authors', 'POST', payload);
        if (!saved) {
            throw new Error('Rekord nie istnieje');
        }
        authorForm.closest('dialog').close();
        toast(editId ? `Zapisano zmiany: ${saved.name}.` : `Dodano autora: ${saved.name}.`);
        await refreshAll();
    } catch (error) {
        console.error(error);
        setFormMessage(authorForm, 'Nie udało się zapisać autora. Spróbuj ponownie.', true);
    } finally {
        button.disabled = false;
    }
});

const OL_URL = 'https://openlibrary.org';
const OL_SEARCH_URL = `${OL_URL}/search.json`;
const WORK_KEY = /^\/works\/OL\d+W$/;
const titleInput = bookForm.elements.title;
const titleHint = document.querySelector('#book-title-hint');
const hintText = titleHint.textContent;
const olList = document.querySelector('#ol-list');
const coverPick = bookForm.querySelector('.cover-pick');
const coverThumb = coverPick.querySelector('.cover-pick-thumb');
const coverLabel = coverPick.querySelector('.cover-pick-label');
const coversButton = document.querySelector('#show-covers');
const removeCoverButton = document.querySelector('#remove-cover');
const coverHint = document.querySelector('#cover-hint');
const coverChoice = document.querySelector('#cover-choice');
const coverGrid = coverChoice.querySelector('.cover-grid');
let suggestions = [];
let activeIndex = -1;
let suggestTimer;
let suggestController;
let coversController;
let coversWorkKey = '';

function validCover(id) {
    return Number.isInteger(id) && id > 0;
}

function setCover(id) {
    bookForm.elements.cover_id.value = id || '';
    coverThumb.hidden = !id;
    coverThumb.style.backgroundImage = id ? `url("${coverUrl(id, 'S')}")` : '';
    coverLabel.textContent = id ? 'Okładka' : 'Bez okładki';
    coversButton.textContent = id ? 'Inne okładki' : 'Wybierz okładkę';
    removeCoverButton.hidden = !id;
}

function closeCovers() {
    coversController?.abort();
    coverChoice.hidden = true;
    coverGrid.replaceChildren();
    coverHint.textContent = '';
    coversButton.setAttribute('aria-expanded', 'false');
}

function closeSuggestions() {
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

function prepareBookForm(coverId, workKey) {
    closeSuggestions();
    closeCovers();
    setCover(coverId);
    bookForm.elements.work_key.value = workKey || '';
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
    closeCovers();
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

function plural(count, one, few, many) {
    if (count === 1) return one;
    const units = count % 10;
    const tens = count % 100;
    return units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many;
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

bookForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(bookForm);
    const data = {
        title: formData.get('title').trim(),
        year: Number(formData.get('year')),
        author_id: Number(formData.get('author_id')),
        cover_id: Number(formData.get('cover_id')) || null,
        work_key: formData.get('work_key') || null,
    };
    const errors = validateBook(data);
    showErrors(bookForm, errors);
    if (Object.keys(errors).length > 0) return;

    const button = bookForm.querySelector('button[type="submit"]');
    button.disabled = true;
    setFormMessage(bookForm, 'Zapisywanie…');
    try {
        const editId = bookForm.dataset.editId;
        const payload = {
            title: data.title,
            year: data.year,
            author_id: data.author_id,
            cover_id: data.cover_id,
            work_key: data.work_key,
        };
        const [saved] = editId
            ? await apiSend(`books?id=eq.${editId}`, 'PATCH', payload)
            : await apiSend('books', 'POST', payload);
        if (!saved) {
            throw new Error('Rekord nie istnieje');
        }
        bookForm.closest('dialog').close();
        toast(editId ? `Zapisano zmiany: ${saved.title}.` : `Dodano książkę: ${saved.title}.`);
        await refreshAll();
    } catch (error) {
        if (error.code === '23505') {
            setFormMessage(bookForm, '');
            showErrors(bookForm, { title: 'Ta książka już jest w katalogu: ten sam tytuł i autor.' });
        } else {
            console.error(error);
            setFormMessage(bookForm, 'Nie udało się zapisać książki. Spróbuj ponownie.', true);
        }
    } finally {
        button.disabled = false;
    }
});

booksList.addEventListener('click', async (event) => {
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
    if (button.dataset.action === 'mark') {
        toggleMark(button);
        return;
    }
    closeMenus();
    button.closest('.book-actions').querySelector('.more').focus();
    const book = currentBooks.get(Number(button.dataset.id));

    if (button.dataset.action === 'edit') {
        prepareBookForm(book.cover_id, book.work_key);
        startEdit(bookForm, book.id, {
            title: book.title,
            year: book.year,
            author_id: book.author_id,
        }, `Edytuj książkę: ${book.title}`);
        return;
    }

    if (!confirm(`Usunąć książkę „${book.title}”?`)) return;
    try {
        await apiSend(`books?id=eq.${book.id}`, 'DELETE');
        forgetBook(book.id);
        toast(`Usunięto książkę: ${book.title}.`);
        await refreshAll();
    } catch (error) {
        console.error(error);
        toast('Nie udało się usunąć książki.', 'error');
    }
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

const themeToggle = document.querySelector('#theme-toggle');

function showTheme(theme) {
    const dark = theme === 'dark';
    themeToggle.textContent = dark ? '\u2600' : '\u263E';
    themeToggle.setAttribute('aria-label', dark ? 'Włącz tryb jasny' : 'Włącz tryb ciemny');
}

themeToggle.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('theme', next);
    showTheme(next);
});

showTheme(document.documentElement.dataset.theme);

readStateFromUrl();
saveStateToUrl('replace');
syncControls();
showSelectedAuthor();
showBooksView();
Promise.all([loadAuthors(), loadBooks(), loadHero()]);
