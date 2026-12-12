import { NextResponse } from 'next/server';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { getDbPool } from '../../../lib/db';
import { ensureGameSavesTable } from '@/lib/initGameSavesTable';
import { requireUser } from '@/lib/serverAuth';
import { FirebaseRequestAuthError } from '@/lib/firebaseAdmin';
import { normalizeCountryFinancialState, roundNeo } from '@/app/logic/economic_logic/neoCurrency';
import { API_ERROR_CODES, createApiErrorPayload } from '@/lib/apiErrors';
import {
    checkRateLimit,
    createRateLimitErrorResponse,
    getCorsHeaders,
    handleCorsPreflight
} from '@/lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS(request: Request) {
    return handleCorsPreflight(request) ?? new NextResponse(null, { status: 204 });
}

// Zod Schema untuk validasi payload save (Strict: tolak field asing yang tidak dikenal)
const SavePayloadSchema = z.object({
    saveId: z.union([z.number().int().positive(), z.string().trim().min(1)]).nullable().optional(),
    saveName: z.string().trim().min(1).max(255),
    countryName: z.string().trim().min(1).max(255),
    countryIso: z.string().trim().min(1).max(10),
    gameDate: z.string().trim().min(1).max(100),
    capital: z.string().trim().max(255).nullable().optional(),
    jumlahPenduduk: z.union([z.number(), z.string()]).optional(),
    anggaran: z.union([z.number(), z.string()]).optional(),
    ideology: z.string().trim().max(100).nullable().optional(),
    religion: z.string().trim().max(100).nullable().optional(),
    unVote: z.union([z.number(), z.string()]).optional(),
    kepuasan: z.union([z.number(), z.string()]).nullable().optional(),
    countryDetail: z.record(z.string(), z.unknown()),
    expectedVersion: z.number().int().optional().nullable(),
    idempotencyKey: z.string().trim().max(128).optional().nullable(),
    schemaVersion: z.string().trim().max(20).default('v2'),
}).strict();

function withSecurityHeaders(response: NextResponse, request?: Request): NextResponse {
    response.headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
    response.headers.set('Pragma', 'no-cache');
    if (request) {
        const cors = getCorsHeaders(request);
        for (const [k, v] of Object.entries(cors)) {
            response.headers.set(k, v);
        }
    }
    return response;
}

export async function GET(request: Request) {
    try {
        const { uid: ownerUid } = await requireUser(request);
        await ensureGameSavesTable();
        const pool = await getDbPool();
        const idParam = new URL(request.url).searchParams.get('id');

        if (idParam !== null && idParam.trim() !== '') {
            const rawId = idParam.trim();
            const numericId = Number(rawId);
            const isNumeric = Number.isSafeInteger(numericId) && numericId > 0;

            const result = isNumeric
                ? await pool.query(
                    'SELECT * FROM game_saves WHERE (id = $1 OR save_uuid = $2) AND owner_uid = $3',
                    [numericId, rawId, ownerUid],
                )
                : await pool.query(
                    'SELECT * FROM game_saves WHERE save_uuid = $1 AND owner_uid = $2',
                    [rawId, ownerUid],
                );

            const row = result.rows[0];
            if (!row) {
                // Mengembalikan 404 jika bukan milik user ini (tidak membocorkan keberadaan)
                return withSecurityHeaders(
                    NextResponse.json({ error: 'Save file not found.' }, { status: 404 })
                );
            }

            return withSecurityHeaders(NextResponse.json({
                ...row,
                anggaran: roundNeo(row.anggaran),
                version: row.version ?? 1,
                schema_version: row.schema_version ?? 'v1',
                updated_at: row.updated_at || row.created_at,
                countryDetail: row.country_detail
                    ? normalizeCountryFinancialState(
                        typeof row.country_detail === 'string'
                            ? JSON.parse(row.country_detail)
                            : row.country_detail,
                    )
                    : null,
            }));
        }

        const result = await pool.query(
            `SELECT id, save_uuid, save_name, country_name, country_iso, game_date, capital,
                    jumlah_penduduk, anggaran, ideology, religion, un_vote,
                    COALESCE(version, 1) AS version,
                    COALESCE(schema_version, 'v1') AS schema_version,
                    COALESCE(updated_at, created_at) AS updated_at,
                    created_at
             FROM game_saves
             WHERE owner_uid = $1
             ORDER BY COALESCE(updated_at, created_at) DESC, id DESC`,
            [ownerUid],
        );

        return withSecurityHeaders(NextResponse.json(result.rows.map((row: Record<string, unknown>) => ({
            ...row,
            anggaran: roundNeo(row.anggaran as number),
        }))));
    } catch (error) {
        if (error instanceof FirebaseRequestAuthError) {
            return withSecurityHeaders(
                NextResponse.json({ error: error.message }, { status: error.status })
            );
        }
        console.error('Error fetching game saves:', error);
        return withSecurityHeaders(
            NextResponse.json({ error: 'Failed to fetch game saves.' }, { status: 500 })
        );
    }
}

export async function POST(request: Request) {
    try {
        const { uid: ownerUid } = await requireUser(request);

        const limitRes = await checkRateLimit(request, 'strict', ownerUid);
        if (!limitRes.success) {
            return createRateLimitErrorResponse(limitRes.retryAfter, request);
        }

        // Batasi ukuran body maksimal 15MB
        const contentLength = Number(request.headers.get('content-length') || 0);
        if (contentLength > 15 * 1024 * 1024) {
            return withSecurityHeaders(
                NextResponse.json(createApiErrorPayload(API_ERROR_CODES.savePayloadTooLarge), { status: 413 }),
                request
            );
        }

        let rawBody: unknown;
        try {
            rawBody = await request.json();
        } catch {
            return withSecurityHeaders(
                NextResponse.json(createApiErrorPayload(API_ERROR_CODES.saveJsonInvalid), { status: 400 }),
                request
            );
        }

        const parseResult = SavePayloadSchema.safeParse(rawBody);
        if (!parseResult.success) {
            return withSecurityHeaders(
                NextResponse.json(createApiErrorPayload(API_ERROR_CODES.savePayloadInvalid), { status: 400 }),
                request
            );
        }

        const {
            saveId,
            saveName,
            countryName,
            countryIso,
            gameDate,
            capital,
            jumlahPenduduk,
            anggaran,
            ideology,
            religion,
            unVote,
            countryDetail,
            expectedVersion,
            idempotencyKey,
            schemaVersion,
        } = parseResult.data;

        await ensureGameSavesTable();
        const pool = await getDbPool();

        // Cek Idempotency Key untuk mencegah duplikasi
        if (idempotencyKey) {
            const existingIdempotent = await pool.query(
                `SELECT id, save_uuid, version, updated_at, created_at
                 FROM game_saves
                 WHERE owner_uid = $1 AND idempotency_key = $2
                 ORDER BY id DESC LIMIT 1`,
                [ownerUid, idempotencyKey],
            );
            if (existingIdempotent.rows.length > 0) {
                const existing = existingIdempotent.rows[0];
                return withSecurityHeaders(NextResponse.json({
                    success: true,
                    insertId: existing.id,
                    saveUuid: existing.save_uuid,
                    version: existing.version ?? 1,
                    message: 'Game state saved successfully (idempotent).',
                }));
            }
        }

        const normalizedBudget = roundNeo(anggaran !== undefined ? anggaran : countryDetail.anggaran);
        const normalizedCountryDetail = normalizeCountryFinancialState({
            ...countryDetail,
            anggaran: normalizedBudget,
        });
        const countryDetailJson = JSON.stringify(normalizedCountryDetail);

        // Jika saveId ada -> Operasi OVERWRITE / UPDATE
        if (saveId !== null && saveId !== undefined) {
            const numericId = typeof saveId === 'number' ? saveId : Number(saveId);
            const isNumeric = Number.isSafeInteger(numericId) && numericId > 0;
            const uuidQuery = !isNumeric ? String(saveId) : null;

            // SEC-004: Wajibkan expectedVersion (>= 1) saat menimpa save existing
            if (expectedVersion === undefined || expectedVersion === null || !Number.isInteger(expectedVersion) || expectedVersion < 1) {
                return withSecurityHeaders(
                    NextResponse.json(createApiErrorPayload(API_ERROR_CODES.saveVersionRequired), { status: 400 })
                );
            }

            const checkResult = isNumeric
                ? await pool.query('SELECT version, budget FROM game_saves WHERE id = $1 AND owner_uid = $2', [numericId, ownerUid])
                : await pool.query('SELECT version, budget FROM game_saves WHERE save_uuid = $1 AND owner_uid = $2', [uuidQuery, ownerUid]);

            if (checkResult.rows.length === 0) {
                return withSecurityHeaders(
                    NextResponse.json({ error: 'Save file not found.' }, { status: 404 })
                );
            }
            const currentVersion = checkResult.rows[0].version ?? 1;
            const previousBudget = Number(checkResult.rows[0].budget ?? 0);
            if (currentVersion > expectedVersion) {
                return withSecurityHeaders(NextResponse.json({
                    ...createApiErrorPayload(API_ERROR_CODES.saveConflict),
                    code: 'SAVE_CONFLICT',
                    currentVersion,
                }, { status: 409 }));
            }

            // SEC-001: Validasi delta anggaran (Opsi A — flag lonjakan ekstrem ke save_anomalies)
            const maxAnomalyDelta = Number(process.env.SAVE_ANOMALY_MAX_DELTA) || 500_000_000;
            const budgetDelta = normalizedBudget - previousBudget;
            if (Number.isFinite(budgetDelta) && budgetDelta > maxAnomalyDelta) {
                try {
                    await pool.query(
                        `CREATE TABLE IF NOT EXISTS save_anomalies (
                            id INTEGER PRIMARY KEY AUTOINCREMENT,
                            uid TEXT NOT NULL,
                            save_id TEXT NOT NULL,
                            delta REAL NOT NULL,
                            reason TEXT NOT NULL,
                            created_at TEXT NOT NULL DEFAULT (datetime('now'))
                        )`
                    );
                    await pool.query(
                        `INSERT INTO save_anomalies (uid, save_id, delta, reason) VALUES ($1, $2, $3, $4)`,
                        [ownerUid, String(saveId), budgetDelta, 'EXTREME_BUDGET_DELTA']
                    );
                } catch {
                    // Jangan gagalkan save user sah jika logging anomali gagal
                }
            }

            const updateQuery = isNumeric
                ? `UPDATE game_saves
                   SET save_name = $1, country_name = $2, country_iso = $3, game_date = $4, capital = $5,
                       jumlah_penduduk = $6, anggaran = $7, ideology = $8, religion = $9, un_vote = $10,
                       country_detail = $11, schema_version = $12, version = COALESCE(version, 1) + 1,
                       updated_at = CURRENT_TIMESTAMP, idempotency_key = $13
                   WHERE id = $14 AND owner_uid = $15
                   RETURNING id, save_uuid, version`
                : `UPDATE game_saves
                   SET save_name = $1, country_name = $2, country_iso = $3, game_date = $4, capital = $5,
                       jumlah_penduduk = $6, anggaran = $7, ideology = $8, religion = $9, un_vote = $10,
                       country_detail = $11, schema_version = $12, version = COALESCE(version, 1) + 1,
                       updated_at = CURRENT_TIMESTAMP, idempotency_key = $13
                   WHERE save_uuid = $14 AND owner_uid = $15
                   RETURNING id, save_uuid, version`;

            const result = await pool.query(updateQuery, [
                saveName,
                countryName,
                countryIso,
                gameDate,
                capital || null,
                jumlahPenduduk ? Number(jumlahPenduduk) : 0,
                normalizedBudget,
                ideology || null,
                religion || null,
                unVote ? Number(unVote) : 0,
                countryDetailJson,
                schemaVersion,
                idempotencyKey || null,
                isNumeric ? numericId : uuidQuery,
                ownerUid,
            ]);

            if (result.rowCount === 0) {
                return withSecurityHeaders(
                    NextResponse.json({ error: 'Save file not found.' }, { status: 404 })
                );
            }

            return withSecurityHeaders(NextResponse.json({
                success: true,
                insertId: result.rows[0]?.id,
                saveUuid: result.rows[0]?.save_uuid,
                version: result.rows[0]?.version ?? 1,
                message: 'Game save updated successfully.',
                messageCode: 'gameSaveUpdated',
            }));
        }

        // Operasi CREATE SAVE BARU -> Hasilkan UUID acak
        const newSaveUuid = randomUUID();
        const result = await pool.query(
            `INSERT INTO game_saves
             (save_name, country_name, country_iso, game_date, capital, jumlah_penduduk, anggaran,
              ideology, religion, un_vote, country_detail, schema_version, version, updated_at, idempotency_key, owner_uid, save_uuid)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 1, CURRENT_TIMESTAMP, $13, $14, $15)
             RETURNING id, save_uuid, version`,
            [
                saveName,
                countryName,
                countryIso,
                gameDate,
                capital || null,
                jumlahPenduduk ? Number(jumlahPenduduk) : 0,
                normalizedBudget,
                ideology || null,
                religion || null,
                unVote ? Number(unVote) : 0,
                countryDetailJson,
                schemaVersion,
                idempotencyKey || null,
                ownerUid,
                newSaveUuid,
            ],
        );

        return withSecurityHeaders(NextResponse.json({
            success: true,
            insertId: result.rows[0]?.id,
            saveUuid: result.rows[0]?.save_uuid,
            version: result.rows[0]?.version ?? 1,
            message: 'Game state saved successfully.',
        }));
    } catch (error) {
        if (error instanceof FirebaseRequestAuthError) {
            return withSecurityHeaders(
                NextResponse.json({ error: error.message }, { status: error.status })
            );
        }
        console.error('Error saving game:', error);
        return withSecurityHeaders(
            NextResponse.json({ error: 'Failed to save game state.' }, { status: 500 })
        );
    }
}

export async function DELETE(request: Request) {
    try {
        const { uid: ownerUid } = await requireUser(request);
        const idParam = new URL(request.url).searchParams.get('id');
        if (!idParam || idParam.trim() === '') {
            return withSecurityHeaders(
                NextResponse.json({ error: 'Invalid save file ID.' }, { status: 400 })
            );
        }

        const rawId = idParam.trim();
        const numericId = Number(rawId);
        const isNumeric = Number.isSafeInteger(numericId) && numericId > 0;

        await ensureGameSavesTable();
        const pool = await getDbPool();

        const result = isNumeric
            ? await pool.query(
                'DELETE FROM game_saves WHERE (id = $1 OR save_uuid = $2) AND owner_uid = $3',
                [numericId, rawId, ownerUid],
            )
            : await pool.query(
                'DELETE FROM game_saves WHERE save_uuid = $1 AND owner_uid = $2',
                [rawId, ownerUid],
            );

        if (result.rowCount === 0) {
            return withSecurityHeaders(
                NextResponse.json({ error: 'Save file not found.' }, { status: 404 })
            );
        }

        return withSecurityHeaders(
            NextResponse.json({ success: true, message: 'Save file deleted successfully.' })
        );
    } catch (error) {
        if (error instanceof FirebaseRequestAuthError) {
            return withSecurityHeaders(
                NextResponse.json({ error: error.message }, { status: error.status })
            );
        }
        console.error('Error deleting save file:', error);
        return withSecurityHeaders(
            NextResponse.json({ error: 'Failed to delete save file.' }, { status: 500 })
        );
    }
}
