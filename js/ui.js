const toastBox = document.querySelector('#toast');
let toastTimer;

export function showErrors(form, errors) {
    form.querySelectorAll('[data-error-for]').forEach((box) => {
        const field = box.dataset.errorFor;
        const message = errors[field] || '';
        box.textContent = message;
        form.elements[field].setAttribute('aria-invalid', message ? 'true' : 'false');
    });
    const firstField = Object.keys(errors)[0];
    if (firstField) form.elements[firstField].focus();
}

export function setFormMessage(form, text, isError) {
    const box = form.querySelector('.form-message');
    box.textContent = text;
    box.classList.toggle('error', Boolean(isError));
}

export function startEdit(form, id, values, title) {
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

export function toast(text, type = 'success') {
    toastBox.textContent = text;
    toastBox.className = `toast ${type}`;
    toastBox.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toastBox.hidden = true;
    }, 4000);
}

export function startAdd(form) {
    delete form.dataset.editId;
    form.reset();
    form.querySelector('h3').textContent = form.dataset.title;
    form.querySelector('button[type="submit"]').textContent = form.dataset.title;
    openForm(form);
}

document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
        if (event.target === dialog || event.target.closest('[data-close]')) dialog.close();
    });
});
