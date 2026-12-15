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

async function api(path) {
    const response = await request(path);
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

function coverUrl(id) {
    return `https://covers.openlibrary.org/b/id/${id}-M.jpg`;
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
    if (form === bookForm && state.authorId) {
        bookForm.elements.author_id.value = state.authorId;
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

bookForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(bookForm);
    const data = {
        title: formData.get('title').trim(),
        year: Number(formData.get('year')),
        author_id: Number(formData.get('author_id')),
    };
    const errors = validateBook(data);
    showErrors(bookForm, errors);
    if (Object.keys(errors).length > 0) return;

    const button = bookForm.querySelector('button[type="submit"]');
    button.disabled = true;
    setFormMessage(bookForm, 'Zapisywanie…');
    try {
        const editId = bookForm.dataset.editId;
        const payload = { title: data.title, year: data.year, author_id: data.author_id };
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
        console.error(error);
        setFormMessage(bookForm, 'Nie udało się zapisać książki. Spróbuj ponownie.', true);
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
