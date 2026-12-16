import { api } from './api.js';
import { SIGN_IN_AGAIN } from './auth.js';
import { el } from './helpers.js';
import { toast } from './ui.js';

const PAGE = 20;
const TABLES = { books: 'książki', authors: 'autora' };
const ACTIONS = {
    INSERT: { label: 'Dodanie', css: 'added' },
    UPDATE: { label: 'Edycja', css: 'edited' },
    DELETE: { label: 'Usunięcie', css: 'deleted' },
};
const FIELDS = {
    title: 'tytuł',
    name: 'imię i nazwisko',
    author_id: 'autor',
    year: 'rok',
    country: 'kraj',
};

const historyList = document.querySelector('#history-list');
const historyStatus = document.querySelector('#history-status');
const moreButton = document.querySelector('#history-more');
const historyFilter = document.querySelector('.history-filter');

let table = '';
let lastId = null;
let lastDay = '';
let dayList = null;
let authorNames = new Map();
let historyController;

function dayLabel(date) {
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return 'Dziś';
    if (date.toDateString() === yesterday.toDateString()) return 'Wczoraj';
    return date.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
}

function showValue(field, value) {
    if (value === null || value === undefined || value === '') return 'brak';
    if (field === 'author_id') return authorNames.get(value) || 'usunięty autor';
    return String(value);
}

function fieldChange(field, before, after) {
    const item = el('li', `${FIELDS[field]}: `);
    item.append(el('del', showValue(field, before)), ' → ', el('ins', showValue(field, after)));
    return item;
}

function coverChange(before, after) {
    if (!before) return el('li', 'okładka: dodana');
    if (!after) return el('li', 'okładka: usunięta');
    return el('li', 'okładka: zmieniona');
}

function details(entry) {
    const list = el('ul', undefined, 'history-changes');
    const before = entry.old_data;
    const after = entry.new_data;
    if (entry.action === 'UPDATE') {
        Object.keys(FIELDS).forEach((field) => {
            if (field in after && before[field] !== after[field]) {
                list.append(fieldChange(field, before[field], after[field]));
            }
        });
        if (before.cover_id !== after.cover_id) {
            list.append(coverChange(before.cover_id, after.cover_id));
        }
    } else {
        const data = after || before;
        const facts = data.title
            ? [showValue('author_id', data.author_id), data.year]
            : [data.country];
        const summary = facts.filter((fact) => fact).join(' · ');
        if (summary) list.append(el('li', summary));
    }
    return list.children.length ? list : null;
}

function entryItem(entry) {
    const data = entry.new_data || entry.old_data;
    const action = ACTIONS[entry.action];
    const changedAt = new Date(entry.changed_at);

    const time = el('time', changedAt.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }), 'history-time');
    time.dateTime = entry.changed_at;

    const what = el('p', undefined, 'history-what');
    what.append(
        el('span', action.label, `badge ${action.css}`),
        ` ${TABLES[entry.table_name]} `,
        el('strong', `„${data.title || data.name}”`),
    );

    const body = el('div');
    body.append(what, el('p', entry.user_email || 'panel Supabase', 'history-who'));
    const changes = details(entry);
    if (changes) body.append(changes);

    const item = el('li', undefined, 'history-item');
    item.tabIndex = -1;
    item.append(time, body);
    return item;
}

function appendEntries(entries) {
    entries.forEach((entry) => {
        const day = dayLabel(new Date(entry.changed_at));
        if (day !== lastDay) {
            lastDay = day;
            dayList = el('ol', undefined, 'history-entries');
            historyList.append(el('h4', day, 'history-day'), dayList);
        }
        dayList.append(entryItem(entry));
    });
}

function historyQuery() {
    const params = new URLSearchParams({
        select: 'id,changed_at,user_email,table_name,action,old_data,new_data',
        order: 'id.desc',
        limit: PAGE + 1,
    });
    if (table) params.set('table_name', `eq.${table}`);
    if (lastId) params.set('id', `lt.${lastId}`);
    return `audit_log?${params}`;
}

export async function loadHistory(reset = true) {
    if (historyController) historyController.abort();
    historyController = new AbortController();
    const signal = historyController.signal;
    if (reset) {
        lastId = null;
        lastDay = '';
        dayList = null;
        historyList.replaceChildren();
        historyStatus.hidden = false;
        historyStatus.classList.remove('error');
        historyStatus.textContent = 'Ładowanie historii…';
        moreButton.hidden = true;
    } else {
        moreButton.disabled = true;
        moreButton.textContent = 'Ładowanie…';
    }
    try {
        const [rows, authors] = await Promise.all([
            api(historyQuery(), { signal, signedIn: true }),
            api('authors?select=id,name', { signal }),
        ]);
        authorNames = new Map(authors.map((author) => [author.id, author.name]));
        const entries = rows.slice(0, PAGE);
        appendEntries(entries);
        if (entries.length) lastId = entries[entries.length - 1].id;
        moreButton.hidden = rows.length <= PAGE;
        if (historyList.children.length) {
            historyStatus.hidden = true;
        } else {
            historyStatus.textContent = 'Brak zmian do pokazania.';
        }
    } catch (error) {
        if (error.name === 'AbortError') return;
        console.error(error);
        if (error.status === 401) {
            toast(SIGN_IN_AGAIN, 'error');
            return;
        }
        historyStatus.hidden = false;
        historyStatus.textContent = 'Nie udało się pobrać historii zmian.';
        historyStatus.classList.add('error');
    } finally {
        moreButton.disabled = false;
        moreButton.textContent = 'Pokaż starsze';
    }
}

historyFilter.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-table]');
    if (!button) return;
    table = button.dataset.table;
    historyFilter.querySelectorAll('button').forEach((other) => {
        other.setAttribute('aria-pressed', String(other === button));
    });
    loadHistory();
});

moreButton.addEventListener('click', async () => {
    const shown = historyList.querySelectorAll('.history-item').length;
    await loadHistory(false);
    const firstNew = historyList.querySelectorAll('.history-item')[shown];
    if (firstNew) firstNew.focus();
});
