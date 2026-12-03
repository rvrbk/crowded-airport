import { NextResponse } from 'next/server';
import { isMailConfigured, renderMail, sendMail } from '../../lib/mail.mjs';

const RECIPIENT = 'info@verbeek.ug';
const SUBJECT = 'Crowded Airport Pilot';
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_CLIENT = 3;
const MAX_TOTAL = 30;
const LIMITS = { name: 100, email: 200, airport: 150, message: 3000 };

// Kept in memory, so it resets when the server restarts, which is fine for a light spam guard.
let sent = [];

function allowRequest(client) {
    const now = Date.now();
    sent = sent.filter((entry) => now - entry.at < WINDOW_MS);

    if (sent.length >= MAX_TOTAL || sent.filter((entry) => entry.client === client).length >= MAX_PER_CLIENT) {
        return false;
    }

    sent.push({ client, at: now });

    return true;
}

export async function POST(request) {
    const body = await request.json().catch(() => null);

    // "website" is a hidden field that people leave empty and bots fill in.
    if (body?.website) {
        return NextResponse.json({ ok: true });
    }

    const fields = {};

    for (const [key, limit] of Object.entries(LIMITS)) {
        fields[key] = typeof body?.[key] === 'string' ? body[key].trim().slice(0, limit) : '';
    }

    if (!fields.name || !fields.airport || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(fields.email)) {
        return NextResponse.json({ error: 'Please fill in your name, a valid email address and your airport.' }, { status: 422 });
    }

    if (!isMailConfigured()) {
        console.error('Pilot request not sent: mail is not configured.');

        return NextResponse.json({ error: 'We could not send your message.' }, { status: 503 });
    }

    if (!allowRequest((request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim())) {
        return NextResponse.json({ error: 'Too many messages. Please try again later.' }, { status: 429 });
    }

    try {
        await sendMail({ to: RECIPIENT, replyTo: fields.email, subject: SUBJECT, html: renderMail('pilot-request', fields) });

        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error('Pilot request failed:', error);

        return NextResponse.json({ error: 'We could not send your message.' }, { status: 500 });
    }
}
