import { NextResponse } from 'next/server';
import { getIndexableIatas } from '../../lib/airports';

export const dynamic = 'force-dynamic';

/**
 * A random airport that has something to see, other than the one in `exclude`.
 */
export async function GET(request) {
    try {
        const exclude = request.nextUrl.searchParams.get('exclude');
        const iatas = (await getIndexableIatas()).filter((iata) => iata !== exclude);

        if (iatas.length === 0) {
            return NextResponse.json({ error: 'No airport found' }, { status: 404 });
        }

        return NextResponse.json({ iata: iatas[Math.floor(Math.random() * iatas.length)] }, { status: 200 });
    } catch (error) {
        console.error('Error:', error);
        return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }
}
