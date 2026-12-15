import { apiSend } from './api.js';
import { SIGN_IN_AGAIN } from './auth.js';
import { state } from './state.js';
import { showErrors, setFormMessage, startEdit, startAdd, toast } from './ui.js';
import { forgetBook } from './shelves.js';
import { booksList, bookById, closeMenus } from './books.js';
import { closeSuggestions } from './suggestions.js';
import { setCover, closeCovers } from './cover-picker.js';
import { refreshAll } from './catalog.js';

const bookForm = document.querySelector('#book-form');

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

function prepareBookForm(coverId, workKey) {
    closeSuggestions();
    closeCovers();
    setCover(coverId);
    bookForm.elements.work_key.value = workKey || '';
}

document.addEventListener('click', (event) => {
    if (!event.target.closest('[data-open="book-form"]')) return;
    startAdd(bookForm);
    prepareBookForm(null);
    if (state.authorId) bookForm.elements.author_id.value = state.authorId;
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
        } else if (error.status === 401) {
            setFormMessage(bookForm, SIGN_IN_AGAIN, true);
        } else {
            console.error(error);
            setFormMessage(bookForm, 'Nie udało się zapisać książki. Spróbuj ponownie.', true);
        }
    } finally {
        button.disabled = false;
    }
});

booksList.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action="edit"], button[data-action="delete"]');
    if (!button) return;
    closeMenus();
    button.closest('.book-actions').querySelector('.more').focus();
    const book = bookById(Number(button.dataset.id));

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
        toast(error.status === 401 ? SIGN_IN_AGAIN : 'Nie udało się usunąć książki.', 'error');
    }
});
