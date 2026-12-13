import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { createServer as createViteServer } from 'vite';
import { env } from './server/config/env.js';
import { connectDatabase } from './server/config/db.js';
import { ensureSeeded } from './server/seed.js';
import apiRouter from './server/routes/api.js';
import { startUrgentWaveChecker } from './server/jobs/urgentWaveChecker.js';
import { startTicketEscalationJob } from './server/jobs/ticketEscalation.js';
async function bootstrap() {
    const app = express();
    app.set('trust proxy', 1);
    app.use(cors({
        origin: true,
        credentials: false,
    }));
    app.use(express.json({ limit: '1mb' }));
    let dbReady = false;
    let dbError = null;
    const initDatabasePromise = connectDatabase()
        .then(() => ensureSeeded(false))
        .then(() => {
        dbReady = true;
        startUrgentWaveChecker();
        startTicketEscalationJob();
    })
        .catch((err) => {
        dbError = err instanceof Error ? err : new Error(String(err));
        console.error('[StudentConnect] Database initialization error:', dbError);
    });
    app.get('/api/health', (_req, res) => {
        if (dbError) {
            res.status(500).json({ ok: false, dbReady: false, error: dbError.message });
            return;
        }
        res.json({ ok: true, dbReady });
    });
    // Ensure API endpoints wait for MongoDB + seed on cold boot
    app.use('/api', async (_req, res, next) => {
        if (!dbReady) {
            await initDatabasePromise;
        }
        if (dbError) {
            res.status(503).json({ error: 'Database unavailable', details: dbError.message });
            return;
        }
        next();
    });
    // Mount REST API under /api
    app.use('/api', apiRouter);
    // Serve generated assets even in production or dev
    app.use('/src/assets', express.static(path.resolve(process.cwd(), 'src/assets')));
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
        const vite = await createViteServer({
            server: { middlewareMode: true },
            appType: 'spa',
        });
        app.use(vite.middlewares);
    }
    else {
        const distDir = path.resolve(process.cwd(), 'dist');
        app.use(express.static(distDir));
        app.get('*', (_req, res) => {
            res.sendFile(path.join(distDir, 'index.html'));
        });
    }
    app.listen(env.PORT, '0.0.0.0', () => {
        console.log(`[StudentConnect] Server listening on http://0.0.0.0:${env.PORT} (DEMO_MODE=${env.DEMO_MODE})`);
    });
}
bootstrap().catch((err) => {
    console.error('[StudentConnect] Fatal startup error:', err);
    process.exit(1);
});
