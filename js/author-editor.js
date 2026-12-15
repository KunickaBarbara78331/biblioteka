import { apiSend } from './api.js';
import { SIGN_IN_AGAIN } from './auth.js';
import { state, saveStateToUrl } from './state.js';
import { showErrors, setFormMessage, startEdit, startAdd, toast } from './ui.js';
import { currentAuthor, detailsSection } from './authors.js';
import { refreshAll } from './catalog.js';

const authorForm = document.querySelector('#author-form');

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

document.addEventListener('click', (event) => {
    if (event.target.closest('[data-open="author-form"]')) startAdd(authorForm);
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
        } else if (error.status === 401) {
            toast(SIGN_IN_AGAIN, 'error');
        } else {
            toast('Nie udało się usunąć autora. Spróbuj ponownie.', 'error');
        }
    }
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
        setFormMessage(authorForm, error.status === 401 ? SIGN_IN_AGAIN : 'Nie udało się zapisać autora. Spróbuj ponownie.', true);
    } finally {
        button.disabled = false;
    }
});
