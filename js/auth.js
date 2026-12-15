import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const AUTH_URL = `${SUPABASE_URL}/auth/v1`;
const STORAGE_KEY = 'biblioteka.session';

export const SIGN_IN_AGAIN = 'Sesja wygasła. Zaloguj się ponownie.';

let session = loadSession();
showSessionState();

function loadSession() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return saved && saved.access_token && saved.refresh_token ? saved : null;
    } catch {
        return null;
    }
}

function showSessionState() {
    document.documentElement.toggleAttribute('data-signed-in', session !== null);
}

function setSession(data) {
    session = data
        ? {
            access_token: data.access_token,
            refresh_token: data.refresh_token,
            expires_at: data.expires_at,
            email: data.user.email,
        }
        : null;
    if (session) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } else {
        localStorage.removeItem(STORAGE_KEY);
    }
    showSessionState();
}

async function authRequest(path, options = {}) {
    const response = await fetch(`${AUTH_URL}/${path}`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...options.headers },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    if (!response.ok) {
        const details = await response.json().catch(() => ({}));
        const error = new Error(details.msg || `HTTP ${response.status}`);
        error.status = response.status;
        error.code = details.error_code;
        throw error;
    }
    return response.status === 204 ? null : response.json();
}

export function signedInEmail() {
    return session ? session.email : null;
}

export async function signIn(email, password) {
    setSession(await authRequest('token?grant_type=password', { body: { email, password } }));
}

export async function signOut() {
    const token = session ? session.access_token : null;
    setSession(null);
    if (token) {
        await authRequest('logout?scope=local', { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    }
}

export function forgetSession() {
    setSession(null);
}

export async function accessToken() {
    if (!session) return null;
    if (Date.now() / 1000 < session.expires_at - 60) return session.access_token;
    try {
        setSession(await authRequest('token?grant_type=refresh_token', { body: { refresh_token: session.refresh_token } }));
    } catch (error) {
        if (!error.status) throw error;
        setSession(null);
    }
    return session ? session.access_token : null;
}
