import crypto from 'node:crypto';
import dotenv from 'dotenv';
dotenv.config();
// Ephemeral fallback secret for preview/dev if JWT_SECRET is not set in environment.
// Never hardcoded to a weak string; generated securely per process when unset.
const fallbackJwtSecret = crypto.randomBytes(32).toString('hex');
const rawPort = process.env.PORT;
const resolvedPort = rawPort && rawPort !== process.env.NGINX_PORT
    ? Number(rawPort)
    : Number(process.env.DEFAULT_APP_PORT || 3000);
const demoMode = process.env.DEMO_MODE !== 'false';
export const env = {
    PORT: resolvedPort,
    MONGODB_URI: process.env.MONGODB_URI || '',
    JWT_SECRET: process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length > 0
        ? process.env.JWT_SECRET.trim()
        : fallbackJwtSecret,
    DEMO_MODE: demoMode,
    URGENT_WAVE_SECONDS: demoMode
        ? Number(process.env.DEMO_URGENT_WAVE_SECONDS || 10)
        : Number(process.env.URGENT_WAVE_SECONDS || 30),
    URGENT_TIMEOUT_SECONDS: demoMode
        ? Number(process.env.DEMO_URGENT_TIMEOUT_SECONDS || 35)
        : Number(process.env.URGENT_TIMEOUT_SECONDS || 300),
    SMTP_HOST: process.env.SMTP_HOST || '',
    SMTP_PORT: Number(process.env.SMTP_PORT || 587),
    SMTP_USER: process.env.SMTP_USER || '',
    SMTP_PASS: process.env.SMTP_PASS || '',
    SMTP_FROM: process.env.SMTP_FROM || 'no-reply@studentconnect.edu',
};
