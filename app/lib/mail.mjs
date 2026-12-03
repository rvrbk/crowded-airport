import fs from 'fs';
import path from 'path';
import handlebars from 'handlebars';
import nodemailer from 'nodemailer';

/**
 * Mail settings use the same variable names as Job Scout (Laravel's MAIL_* settings), so the same block
 * can be copied between the two apps' .env files:
 *   MAIL_MAILER (smtp, or log to only print mails), MAIL_SCHEME (smtps for implicit TLS), MAIL_HOST,
 *   MAIL_PORT, MAIL_USERNAME, MAIL_PASSWORD, MAIL_FROM_ADDRESS, MAIL_FROM_NAME.
 */
const DEFAULT_FROM_ADDRESS = 'noreply@crowded-airport.com';
const DEFAULT_FROM_NAME = 'Crowded Airport';

let transporter;

function cleaned(value) {
    return value && value !== 'null' ? value : '';
}

export function isMailConfigured() {
    return process.env.MAIL_MAILER !== 'log' && cleaned(process.env.MAIL_HOST) !== '';
}

function getTransporter() {
    if (!transporter) {
        if (!isMailConfigured()) {
            transporter = nodemailer.createTransport({ jsonTransport: true });
        } else {
            const port = Number(process.env.MAIL_PORT || 587);
            const username = cleaned(process.env.MAIL_USERNAME);

            transporter = nodemailer.createTransport({
                host: process.env.MAIL_HOST,
                port,
                secure: process.env.MAIL_SCHEME === 'smtps' || port === 465,
                auth: username ? { user: username, pass: cleaned(process.env.MAIL_PASSWORD) } : undefined,
            });
        }
    }

    return transporter;
}

function fromHeader() {
    const address = cleaned(process.env.MAIL_FROM_ADDRESS) || DEFAULT_FROM_ADDRESS;
    const configuredName = cleaned(process.env.MAIL_FROM_NAME);
    // Laravel's "${APP_NAME}" placeholder is not expanded here.
    const name = configuredName && !configuredName.includes('${') ? configuredName : DEFAULT_FROM_NAME;

    return { name, address };
}

/**
 * @param {{ to: string, subject: string, html: string, replyTo?: string }} message
 */
export async function sendMail({ to, subject, html, replyTo }) {
    const result = await getTransporter().sendMail({ from: fromHeader(), to, replyTo, subject, html });

    if (!isMailConfigured()) {
        console.log(`[mail not configured, not sent] to=${to} subject=${subject}`);
    }

    return result;
}

/**
 * Renders mail-templates/<name>.hbs inside mail-templates/layout.hbs.
 *
 * @param {string} name template name without extension
 * @param {object} data
 * @returns {string} HTML
 */
export function renderMail(name, data) {
    const directory = path.join(process.cwd(), 'mail-templates');
    const environment = handlebars.create();

    environment.registerPartial('layout', fs.readFileSync(path.join(directory, 'layout.hbs'), 'utf8'));

    return environment.compile(fs.readFileSync(path.join(directory, `${name}.hbs`), 'utf8'))(data);
}
