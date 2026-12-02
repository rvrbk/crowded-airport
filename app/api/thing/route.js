import { NextResponse } from 'next/server';
import { prisma } from '../../lib/prisma';
import { allowVote } from '../../lib/voteLimit';
import { CATEGORIES, resolveCategory } from '../../lib/categories.mjs';
import sgMail from '@sendgrid/mail';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import handlebars from 'handlebars';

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
                
                dotenv.config();

                // Send welcome email
                
                sgMail.setApiKey(process.env.SENDGRID_API_KEY);

                const templatePath = path.join(process.cwd(), 'mail-templates', 'thanks-for-adopting.hbs');
                const templateFile = fs.readFileSync(templatePath, 'utf8');
                const template = handlebars.compile(templateFile);
        
                let message = template({
                    name: user.name,
                    amenity: newThing
                });
        
                sgMail.send({
                    to: user.email,
                    from: 'noreply@crowded-airport.com',
                    subject: 'Crowded Airport | Your adoption',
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
        let deleted = false;

        if (votes === 'up') {
            updatedData.lastVerifiedAt = new Date();
            updatedData.missedRefreshes = 0;

            if (existingThing.votes < 5) {
                updatedData.votes = existingThing.votes + 1;
            }

            if (existingThing.status === 'disputed' || existingThing.status === 'stale') {
                updatedData.status = 'active';
            }
        } else if (existingThing.votes > 0) {
            updatedData.votes = existingThing.votes - 1;
        } else if (existingThing.source === 'osm') {
            // Keep the row (and its place id) so the next refresh does not re-create it.
            updatedData.status = 'disputed';
        } else {
            await prisma.thing.delete({ where: { id: Number(id) } });
            deleted = true;
        }

        const response = !deleted
            ? NextResponse.json(await prisma.thing.update({ where: { id: Number(id) }, data: updatedData }), { status: 200 })
            : NextResponse.json('', { status: 200 });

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
 