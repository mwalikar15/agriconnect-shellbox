import { NextResponse } from 'next/server';

export async function POST(request) {
    try {
        const body = await request.json();
        const backendUrl = process.env.AGRO_API_URL || 'http://127.0.0.1:8000';
        const res = await fetch(`${backendUrl}/api/farmers-ndvi`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        const data = await res.json();
        return NextResponse.json(data);
    } catch (error) {
        console.error("Error proxying farmers-ndvi:", error);
        return NextResponse.json({ status: 'Error', message: 'Failed to fetch farmers NDVI' }, { status: 500 });
    }
}
