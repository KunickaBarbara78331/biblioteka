import { signIn, signOut, signedInEmail } from './auth.js';
import { showErrors, setFormMessage, startAdd, toast } from './ui.js';
import { showView } from './panel.js';

const editModeButton = document.querySelector('#edit-mode-button');
const editBar = document.querySelector('.edit-bar');
const editBarEmail = document.querySelector('#edit-bar-email');
const endEditButton = document.querySelector('#end-edit-button');
const loginForm = document.querySelector('#login-form');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function showEmail() {
    editBarEmail.textContent = signedInEmail() || '';
}

function validateLogin(data) {
    const errors = {};
    if (!data.email) {
        errors.email = 'Podaj adres e-mail.';
    } else if (!EMAIL.test(data.email)) {
        errors.email = 'Podaj poprawny adres e-mail, np. ola@example.com.';
    }
    if (!data.password) {
        errors.password = 'Podaj hasło.';
    }
    return errors;
}

function loginErrorMessage(error) {
    if (error.code === 'invalid_credentials') return 'Nieprawidłowy e-mail lub hasło.';
    if (error.status === 429) return 'Za dużo prób logowania. Spróbuj za kilka minut.';
    if (!error.status) return 'Brak połączenia z serwerem. Spróbuj ponownie.';
    return 'Nie udało się zalogować. Spróbuj ponownie.';
}

editModeButton.addEventListener('click', () => {
    startAdd(loginForm);
});

endEditButton.addEventListener('click', async () => {
    await signOut();
    editModeButton.focus();
    toast('Tryb edycji zakończony.');
});

loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(loginForm);
    const data = {
        email: formData.get('email').trim(),
        password: formData.get('password'),
    };
    const errors = validateLogin(data);
    showErrors(loginForm, errors);
    if (Object.keys(errors).length > 0) return;

    const button = loginForm.querySelector('button[type="submit"]');
    button.disabled = true;
    setFormMessage(loginForm, 'Logowanie…');
    try {
        await signIn(data.email, data.password);
        showEmail();
        showView();
        loginForm.reset();
        loginForm.closest('dialog').close();
        editBar.focus();
        toast(`Tryb edycji włączony: ${data.email}.`);
    } catch (error) {
        console.error(error);
        setFormMessage(loginForm, loginErrorMessage(error), true);
    } finally {
        button.disabled = false;
    }
});

showEmail();
