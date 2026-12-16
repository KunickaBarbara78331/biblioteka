import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { accessToken, forgetSession } from './auth.js';

async function request(path, options = {}) {
    const headers = { apikey: SUPABASE_KEY, ...options.headers };
    if (options.signedIn) {
        const token = await accessToken();
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }
    }
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
        signal: options.signal,
        headers,
    });
    if (response.status === 401 && options.signedIn) {
        forgetSession();
    }
    const allowed = options.allowStatus || [];
    if (!response.ok && !allowed.includes(response.status)) {
        const error = new Error(`HTTP ${response.status}`);
        error.status = response.status;
        throw error;
    }
    return response;
}

export async function api(path, options) {
    const response = await request(path, options);
    return response.json();
}

export async function apiWithCount(path, signal) {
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

export async function apiSend(path, method, body) {
    const headers = {
        apikey: SUPABASE_KEY,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
    };
    const token = await accessToken();
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 401) {
        forgetSession();
    }
    if (!response.ok) {
        const details = await response.json().catch(() => ({}));
        const error = new Error(details.message || `HTTP ${response.status}`);
        error.status = response.status;
        error.code = details.code;
        throw error;
    }
    return response.status === 204 ? null : response.json();
}
