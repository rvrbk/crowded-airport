import { PrismaClient } from '@prisma/client';
import { renderMail, sendMail } from '../app/lib/mail.mjs';
import dotenv from 'dotenv';
import { pathToFileURL } from 'url';

dotenv.config();

const prisma = new PrismaClient();

// get all the amenities that have been viewed in the last week
// loop through them and get their clicks, also what their popularity is 
// in terms od upvotes/downvotes and if it is about to be deleted

export async function fetchAmenitiesAndMail() {
    const users = await prisma.user.findMany();
    let oneWeekAgo = new Date();
    oneWeekAgo = new Date(oneWeekAgo.setDate(oneWeekAgo.getDate() - 7));

    for (const user of users) {
        let amenities = await prisma.UserThing.findMany({
            where: {
                user_id: user.id
            },
            include: {
                thing: {
                    include: {
                        airport: true
                    }
                }
            }
        });

        if (amenities.length === 0) {
            continue;
        }

        for (const amenity of amenities) {
            let { airport } = amenity.thing;
            let { thing } = amenity;

            let upvoteClicks = await prisma.upvoteClicks.findMany({
                where: {
                    thing_id: thing.id,
                    createdAt: {
                        gt: oneWeekAgo
                    } 
                }
            });
            
            let navigationClicks = await prisma.navigationClicks.findMany({
                where: {
                    thing_id: thing.id,
                    createdAt: {
                        gt: oneWeekAgo
                    } 
                }
            });

            amenity.upvoteClicks = upvoteClicks;
            amenity.navigationClicks = navigationClicks;
        }

        const message = renderMail('adoptionreport', {
            name: user.name,
            amenities: amenities
        });

        try {
            await sendMail({
                to: user.email,
                subject: 'Crowded Airport | Your weekly amenity update',
                html: message,
            });
            console.log('Email sent');
        } catch (error) {
            console.error(error);
        }
    }
}

// Only run when executed directly (npm run mail_adoptionreports), not when imported by cron.mjs
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    fetchAmenitiesAndMail().catch((e) => {
        console.error(e);
    }).finally(async () => {
        await prisma.$disconnect();
    });
}