import { NextResponse } from 'next/server';
import { prisma } from '../../lib/prisma';
import { allowVote } from '../../lib/voteLimit';
import { CATEGORIES, resolveCategory } from '../../lib/categories.mjs';
import { renderMail, sendMail } from '../../lib/mail.mjs';
import { adoptionShareLinks } from '../../lib/share.mjs';

/**
 * Things start at 5 votes. The third "It is not here" from different people (votes 5 to 4 to 3, then at 3 or
 * less) hides the thing.
 */
const HIDE_AT_VOTES = 3;

export async function GET(request) {
    const { searchParams } = new URL(request.url);
    
    const iata = searchParams.get('iata');
    const thing = searchParams.get('thing');
   
    try {
        const currentDate = new Date();
        const conditions = { where: { status: 'active' } };

        if (iata) {
            conditions.where = {
                iata,
                status: 'active',
                OR: [
                    {
                        fromDate: {
                            lte: currentDate
                        },
                        tillDate: {
                            gte: currentDate
                        }
                    },
                    {
                        fromDate: null,
                        tillDate: null
                    }
                ]
            };

            if (!thing) {
                conditions.distinct = ['thing'];
            }
        }

        if (thing) {
            conditions.where.thing = {
                contains: thing
            };
        }

        conditions.orderBy = {
            thing: 'asc'
        }

        const things = await prisma.thing.findMany(conditions);

        return NextResponse.json(things.map((item) => ({ ...item, category: resolveCategory(item) })), { status: 200 });
    } catch (error) {
        console.error('Error:', error);
        return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const { thing, iata, latitude, longitude, userName, userEmail, fromDate, tillDate, category } = await request.json();

        if (thing && iata && longitude && latitude) {
            let data = {
                thing,
                iata,
                latitude,
                longitude,
                source: 'user',
                lastVerifiedAt: new Date(),
                category: CATEGORIES.some((known) => known.id === category) ? category : null
            };

            // Handle temporary amenity
            if (fromDate && tillDate) {
                data.fromDate = fromDate;
                data.tillDate = tillDate;
            }

            const newThing = await prisma.thing.create({
                data,
            });

            // Handle adoption
            if (userName && userEmail) {
                let user = await prisma.user.findUnique({
                    where: {
                        email: userEmail
                    }
                });
                
                if (user) {
                    user = await prisma.user.update({
                        where: {
                            email: userEmail
                        },
                        data: {
                            name: userName
                        }
                    });
                }
                else {
                    user = await prisma.user.create({
                        data: {
                            name: userName,
                            email: userEmail
                        }
                    });
                }

                await prisma.userThing.create({
                    data: {
                        user_id: user.id,
                        thing_id: newThing.id
                    }
                });
                
                // Send welcome email
                
                const airport = await prisma.airport.findUnique({ where: { iata: newThing.iata } });
                const message = renderMail('thanks-for-adopting', {
                    name: user.name,
                    amenity: newThing,
                    shareLinks: adoptionShareLinks(newThing.thing, newThing.iata, airport?.name ?? newThing.iata)
                });

                sendMail({
                    to: user.email,
                    subject: 'Crowded Airport | Thank you for adopting an amenity',
                    html: message,
                }).then(() => {
                    console.log('Email sent')
                }).catch((error) => {
                    console.error(error)
                });
            }

            return NextResponse.json(newThing, { status: 200 });
        }

        return NextResponse.json('', { status: 200 });
    } catch (error) {
        console.error('Error saving thing:', error);
        return NextResponse.json({ error: 'Failed to save thing' }, { status: 500 });
    }
}

export async function PATCH(request) {
    try {
        const { votes, id } = await request.json();

        if (!id) {
            return NextResponse.json({ error: 'ID is required' }, { status: 400 });
        }

        const existingThing = await prisma.thing.findUnique({
            where: { id: Number(id) },
        });

        if (!existingThing) {
            return NextResponse.json({ error: 'Thing not found' }, { status: 404 });
        }

        if (votes !== 'up' && votes !== 'down') {
            return NextResponse.json({ error: 'votes must be up or down' }, { status: 400 });
        }

        if (request.cookies.get(`voted_${id}`) || !allowVote(request, existingThing.id)) {
            return NextResponse.json({ error: 'Already voted' }, { status: 429 });
        }

        let updatedData = {};

        if (votes === 'up') {
            updatedData.lastVerifiedAt = new Date();
            updatedData.missedRefreshes = 0;

            if (existingThing.votes < 5) {
                updatedData.votes = existingThing.votes + 1;
            }

            if (existingThing.status === 'disputed' || existingThing.status === 'stale') {
                updatedData.status = 'active';
            }
        } else {
            updatedData.votes = Math.max(0, existingThing.votes - 1);

            // Enough different people say it is not here: hide it. The row is kept (instead of deleted) because
            // clicks and adoptions refer to it, and so the next refresh does not re-create an OpenStreetMap place.
            if (existingThing.votes <= HIDE_AT_VOTES) {
                updatedData.status = 'disputed';
            }
        }

        const response = NextResponse.json(await prisma.thing.update({ where: { id: Number(id) }, data: updatedData }), { status: 200 });

        response.cookies.set(`voted_${id}`, 'true', {
            path: '/',
            maxAge: 60 * 60 * 24 * 365,
            httpOnly: true,
            sameSite: 'strict'
        });

        return response;
    } catch (error) {
        console.error('Error updating thing:', error);
        return NextResponse.json({ error: 'Failed to update thing' }, { status: 500 });
    }
}
 