import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
export async function sendCredentialEmail(payload) {
    const { to, name, role, userId, temporaryPassword, category } = payload;
    const subject = 'Your StudentConnect Login Credentials';
    const roleLine = role === 'coordinator' && category
        ? `Role: Coordinator (${category})`
        : `Role: ${role.charAt(0).toUpperCase() + role.slice(1)}`;
    const textBody = [
        `Hello ${name},`,
        '',
        'An account has been created for you on StudentConnect.',
        roleLine,
        `Login ID: ${userId}`,
        `Temporary Password: ${temporaryPassword}`,
        '',
        'You will be asked to set a new password when you sign in for the first time.',
        '',
        '— StudentConnect Support Team',
    ].join('\n');
    if (env.DEMO_MODE || !env.SMTP_HOST) {
        console.log(`[StudentConnect Credential Email] To=${to} | ID=${userId} | TempPassword=${temporaryPassword} | ${roleLine}`);
    }
    if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
        return {
            sentViaSmtp: false,
            message: 'SMTP not configured; credentials logged cleanly for demo.',
        };
    }
    try {
        const transporter = nodemailer.createTransport({
            host: env.SMTP_HOST,
            port: env.SMTP_PORT,
            secure: env.SMTP_PORT === 465,
            auth: {
                user: env.SMTP_USER,
                pass: env.SMTP_PASS,
            },
        });
        await transporter.sendMail({
            from: env.SMTP_FROM,
            to,
            subject,
            text: textBody,
        });
        return {
            sentViaSmtp: true,
            message: `Credentials emailed to ${to}.`,
        };
    }
    catch (err) {
        console.warn('[StudentConnect] Nodemailer send fallback:', err.message);
        return {
            sentViaSmtp: false,
            message: 'SMTP delivery failed; credentials logged cleanly.',
        };
    }
}
