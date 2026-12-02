import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Removes every amenity that was copied from Google Places, together with its click history:
 *  - rows the refresh job created or adopted (source = 'google'), and
 *  - rows from the old bulk import (prisma/seed_amenities.mjs), recognised by being created in the
 *    minutes right before their airport's PlacesImport marker, with no placeId and no adopter.
 * Then resets every airport's lastRefreshedAt so the OpenStreetMap refresh refills them.
 *
 * Dry run by default (everything runs in a transaction that is rolled back). Pass --confirm to delete.
 */
const CONFIRM = process.argv.includes('--confirm');
const prisma = new PrismaClient();

class DryRun extends Error {}

async function main() {
    try {
        await prisma.$transaction(async (tx) => {
            await tx.$executeRaw`
                CREATE TEMP TABLE purge_ids ON COMMIT DROP AS
                SELECT t."id" FROM "Thing" t
                WHERE t."source" = 'google'
                  AND NOT EXISTS (SELECT 1 FROM "UserThing" u WHERE u."thing_id" = t."id")
                UNION
                SELECT t."id" FROM "Thing" t
                JOIN "PlacesImport" p ON p."iata" = t."iata"
                WHERE t."source" = 'user' AND t."placeId" IS NULL
                  AND t."createdAt" BETWEEN p."createdAt" - INTERVAL '15 minutes' AND p."createdAt" + INTERVAL '1 minute'
                  AND NOT EXISTS (SELECT 1 FROM "UserThing" u WHERE u."thing_id" = t."id")`;

            const [{ n: things }] = await tx.$queryRaw`SELECT COUNT(*)::int AS n FROM purge_ids`;
            const [{ n: adopted }] = await tx.$queryRaw`SELECT COUNT(*)::int AS n FROM "Thing" t WHERE t."source" = 'google' AND EXISTS (SELECT 1 FROM "UserThing" u WHERE u."thing_id" = t."id")`;
            const [{ n: review }] = await tx.$queryRaw`
                SELECT COUNT(*)::int AS n FROM "Thing" t
                WHERE t."source" = 'user' AND t."placeId" IS NULL AND t."createdAt" < '2024-11-01'
                  AND t."id" NOT IN (SELECT "id" FROM purge_ids)`;

            console.log(`Things to delete: ${things}`);
            console.log(`Google things kept because someone adopted them: ${adopted} (handle by hand)`);
            console.log(`Old user rows from before 2024-11-01 NOT matched as imports (review by hand): ${review}`);

            if (!CONFIRM) {
                throw new DryRun();
            }

            for (const table of ['MarkerClicks', 'NavigationClicks', 'UpvoteClicks', 'DownvoteClicks']) {
                const deleted = await tx.$executeRawUnsafe(`DELETE FROM "${table}" WHERE "thing_id" IN (SELECT "id" FROM purge_ids)`);
                console.log(`${table}: deleted ${deleted}`);
            }

            const deletedThings = await tx.$executeRaw`DELETE FROM "Thing" WHERE "id" IN (SELECT "id" FROM purge_ids)`;
            const resetAirports = await tx.$executeRaw`UPDATE "Airport" SET "lastRefreshedAt" = NULL`;
            console.log(`Thing: deleted ${deletedThings}; airports reset: ${resetAirports}`);
        }, { timeout: 300000, maxWait: 30000 });

        console.log('Done.');
    } catch (error) {
        if (error instanceof DryRun) {
            console.log('Dry run: nothing was changed. Re-run with --confirm to delete.');
            return;
        }

        throw error;
    }
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
