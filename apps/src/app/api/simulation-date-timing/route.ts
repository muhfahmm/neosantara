import { NextResponse } from 'next/server';
import { API_ERROR_CODES, createApiErrorPayload } from '@/lib/apiErrors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface SimulationDateTiming {
    date: string;
    tickToPaintMs: number;
    commitMs: number;
    queuedMs: number;
    speed: number;
    source: string;
    rustDateMs: number;
    playerPresent: boolean;
    longTaskMs: number;
}

function isSimulationDateTiming(value: unknown): value is SimulationDateTiming {
    if (!value || typeof value !== 'object') return false;
    const timing = value as Partial<SimulationDateTiming>;
    const parsedDate = typeof timing.date === 'string'
        ? new Date(`${timing.date}T00:00:00Z`)
        : null;
    return typeof timing.date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(timing.date) &&
        parsedDate !== null &&
        !Number.isNaN(parsedDate.getTime()) &&
        parsedDate.toISOString().slice(0, 10) === timing.date &&
        Number.isFinite(timing.tickToPaintMs) &&
        Number(timing.tickToPaintMs) >= 0 &&
        Number.isFinite(timing.commitMs) &&
        Number(timing.commitMs) >= 0 &&
        Number.isFinite(timing.queuedMs) &&
        Number(timing.queuedMs) >= 0 &&
        Number.isFinite(timing.speed) &&
        Number(timing.speed) > 0 &&
        (timing.source === 'clock' || timing.source === 'date-commit') &&
        Number.isFinite(timing.rustDateMs) &&
        Number(timing.rustDateMs) >= 0 &&
        typeof timing.playerPresent === 'boolean' &&
        Number.isFinite(timing.longTaskMs) &&
        Number(timing.longTaskMs) >= 0;
}

function isLocalDevelopmentHostname(hostname: string): boolean {
    const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
        normalized === 'localhost' ||
        normalized.endsWith('.localhost') ||
        normalized === '::1'
    ) {
        return true;
    }

    const octets = normalized.split('.').map(Number);
    if (
        octets.length !== 4 ||
        octets.some(octet => !Number.isInteger(octet) || octet < 0 || octet > 255)
    ) {
        return false;
    }

    return octets[0] === 10 ||
        octets[0] === 127 ||
        (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
        (octets[0] === 192 && octets[1] === 168) ||
        (octets[0] === 169 && octets[1] === 254);
}

export async function POST(request: Request) {
    const origin = request.headers.get('origin');
    const requestHost = request.headers.get('x-forwarded-host') || request.headers.get('host');
    const forwardedProtocol = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    if (!origin || !requestHost) {
        return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.simulationOriginInvalid), { status: 403 });
    }
    let originUrl: URL;
    try {
        originUrl = new URL(origin);
    } catch {
        return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.simulationOriginInvalid), { status: 403 });
    }
    const requestProtocol = forwardedProtocol || new URL(request.url).protocol.slice(0, -1);
    let requestHostname: string;
    try {
        requestHostname = new URL(`${requestProtocol}://${requestHost}`).hostname;
    } catch {
        return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.simulationOriginInvalid), { status: 403 });
    }

    const isSameOrigin = originUrl.host === requestHost &&
        originUrl.protocol === `${requestProtocol}:`;
    const isLocalDevelopmentAlias = process.env.NODE_ENV === 'development' &&
        (originUrl.protocol === 'http:' || originUrl.protocol === 'tauri:') &&
        isLocalDevelopmentHostname(originUrl.hostname) &&
        isLocalDevelopmentHostname(requestHostname);
    if (!isSameOrigin && !isLocalDevelopmentAlias) {
        return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.simulationOriginInvalid), { status: 403 });
    }

    const contentLength = Number(request.headers.get('content-length') || 0);
    if (contentLength > 2048) {
        return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.simulationPayloadTooLarge), { status: 413 });
    }

    let payload: unknown;
    try {
        payload = await request.json();
    } catch {
        return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.simulationJsonInvalid), { status: 400 });
    }
    if (!isSimulationDateTiming(payload)) {
        return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.simulationTimingInvalid), { status: 400 });
    }

    console.info(
        `[simulation-date] ${payload.date} | tick-to-paint=${payload.tickToPaintMs.toFixed(1)}ms | ` +
        `commit=${payload.commitMs.toFixed(1)}ms | queued=${payload.queuedMs.toFixed(1)}ms | ` +
        `rust-date=${payload.rustDateMs.toFixed(3)}ms | long-task=${payload.longTaskMs.toFixed(1)}ms | ` +
        `player=${payload.playerPresent ? 'yes' : 'no'} | ` +
        `source=${payload.source} | speed=${payload.speed}x`,
    );
    return NextResponse.json({ logged: true });
}
