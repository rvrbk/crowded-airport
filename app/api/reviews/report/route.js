import { NextResponse } from 'next/server';
import { prisma } from '../../../lib/prisma';
import { findDeviceUser } from '../../../lib/device';
import { allowCall } from '../../../lib/rateLimit';
import { REPORTS_TO_HIDE } from '../../../lib/reviews.mjs';

/**
 * Reports a review. Reviews reported by enough different travellers are hidden until a moderator looks at them.
 */
export async function POST(request) {
    try {
        if (!allowCall(request, 'review-report', 30, 60 * 60 * 1000)) {
            return NextResponse.json({ error: 'Too many requests. Try again later.' }, { status: 429 });
        }

        const { reviewId } = await request.json();
        const id = Number(reviewId);
        const review = Number.isInteger(id) ? await prisma.review.findUnique({ where: { id } }) : null;

        if (!review) {
            return NextResponse.json({ error: 'Unknown review.' }, { status: 404 });
        }

        const known = await findDeviceUser();

        // Only travellers who checked in somewhere can report, so a fresh cookie cannot be used to hide reviews.
        if (!known || (await prisma.checkIn.count({ where: { user_id: known.user.id } })) === 0) {
            return NextResponse.json({ error: 'Check in at an airport to report a review.' }, { status: 403 });
        }

        if (review.user_id === known.user.id) {
            return NextResponse.json({ error: 'You cannot report your own review.' }, { status: 400 });
        }

        await prisma.reviewReport.createMany({ data: [{ review_id: review.id, user_id: known.user.id }], skipDuplicates: true });

        const reports = await prisma.reviewReport.count({ where: { review_id: review.id } });

        if (reports >= REPORTS_TO_HIDE && !review.hidden) {
            await prisma.review.update({ where: { id: review.id }, data: { hidden: true } });
        }

        return NextResponse.json({ reported: true }, { status: 200 });
    } catch (error) {
        console.error('Error:', error);
        return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }
}
