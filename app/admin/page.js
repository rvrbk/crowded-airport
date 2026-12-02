import { prisma } from '../lib/prisma';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

/**
 * Recent amenity refresh runs. Needs ?token=<ADMIN_TOKEN>; without ADMIN_TOKEN set nothing is shown.
 */
export default async function Admin({ searchParams }) {
    const allowed = process.env.ADMIN_TOKEN && searchParams?.token === process.env.ADMIN_TOKEN;

    if (!allowed) {
        return <div className="flex items-center justify-center h-dvh bg-gray-100">Not found</div>;
    }

    const runs = await prisma.refreshRun.findMany({ orderBy: { startedAt: 'desc' }, take: 30 });
    const columns = ['airports', 'requests', 'added', 'updated', 'stale', 'expired', 'failures'];

    return (
        <div className="p-6 bg-gray-100 min-h-dvh overflow-auto">
            <h1 className="text-2xl text-indigo-500 mb-4">Amenity refresh runs</h1>
            <table className="text-sm bg-white shadow rounded-md">
                <thead>
                    <tr className="text-left">
                        <th className="p-2">Started</th>
                        {columns.map((column) => <th key={column} className="p-2">{column}</th>)}
                        <th className="p-2">Budget hit</th>
                        <th className="p-2">Errors</th>
                    </tr>
                </thead>
                <tbody>
                    {runs.map((run) => (
                        <tr key={run.id} className={`border-t ${run.failures > 0 || !run.finishedAt ? 'bg-red-50' : ''}`}>
                            <td className="p-2">{run.startedAt.toISOString().slice(0, 16).replace('T', ' ')}{!run.finishedAt && ' (unfinished)'}</td>
                            {columns.map((column) => <td key={column} className="p-2">{run[column]}</td>)}
                            <td className="p-2">{run.budgetHit ? 'yes' : 'no'}</td>
                            <td className="p-2 whitespace-pre-wrap max-w-md">{run.errors}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
