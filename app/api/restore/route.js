import { NextResponse } from 'next/server';
import { prisma } from '../../lib/prisma';
import { createAnonymousUser, findDeviceUser, hashToken, mergeUsers, newToken, setDeviceCookie } from '../../lib/device';
import { allowCall } from '../../lib/rateLimit';

/**
 * Redeems the link from the email. It is a POST made by the page, so mail scanners that open links
 * do not use it up.
 */
export async function POST(request) {
    try {
        if (!allowCall(request, 'restore', 20, 60 * 60 * 1000)) {
            return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
        }

        const { token } = await request.json();

        if (typeof token !== 'string' || token.length < 32) {
            return NextResponse.json({ error: 'This link is not valid.' }, { status: 400 });
        }

        const claimed = await prisma.restoreToken.updateMany({
            where: { tokenHash: hashToken(token), usedAt: null, expiresAt: { gt: new Date() } },
            data: { usedAt: new Date() },
        });

        if (claimed.count !== 1) {
            return NextResponse.json({ error: 'This link has expired or was already used. Request a new one.' }, { status: 410 });
        }

        const { email } = await prisma.restoreToken.findUnique({ where: { tokenHash: hashToken(token) } });
        const owner = await prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
        const current = await findDeviceUser();
        let cookieToken = null;

        if (owner && current) {
            await mergeUsers(current.user.id, owner.id);
        } else if (owner) {
            cookieToken = newToken();
            await prisma.device.create({ data: { tokenHash: hashToken(cookieToken), user_id: owner.id } });
        } else if (current) {
            await prisma.user.update({ where: { id: current.user.id }, data: { email } });
        } else {
            const created = await createAnonymousUser();
            await prisma.user.update({ where: { id: created.user.id }, data: { email } });
            cookieToken = created.token;
        }

        const response = NextResponse.json({ restored: true }, { status: 200 });

        if (cookieToken) {
            setDeviceCookie(response, cookieToken);
        }

        return response;
    } catch (error) {
        console.error('Error:', error);
        return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }
}
