import { NextResponse } from 'next/server';

export async function GET(request) {
    try {
        const backendUrl = process.env.AGRO_API_URL || 'http://127.0.0.1:8000';
        const res = await fetch(`${backendUrl}/api/ndvi-tile-url`);
        const data = await res.json();
        return NextResponse.json(data);
    } catch (error) {
        console.error("Error proxying ndvi-tile-url:", error);
        return NextResponse.json({ status: 'Error', message: 'Failed to fetch NDVI tile URL' }, { status: 500 });
    }
}
