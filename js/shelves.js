import { el } from './helpers.js';

export const SHELVES = {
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

export const marks = {
    favorites: loadMarks('favorites'),
    read: loadMarks('read'),
};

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

export function bookMarks(book) {
    const box = el('div', undefined, 'marks');
    box.append(markButton(book, 'favorites'), markButton(book, 'read'));
    return box;
}

export function toggleMark(button) {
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

export function forgetBook(id) {
    Object.keys(marks).forEach((name) => {
        if (marks[name].delete(id)) saveMarks(name);
    });
}
