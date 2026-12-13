import { AuditLog } from '../models/index.js';

export async function recordAuditLog(params) {
    try {
        const { actor = null, action, ticket = null, ticketCode = '', details = '', timestamp = new Date(), } = params;
        await AuditLog.create({
            actor: actor?._id || null,
            actorName: actor?.name || 'System',
            actorUserId: actor?.userId || 'SYS',
            actorRole: actor?.role || 'system',
            action,
            ticket: ticket?._id || ticket || null,
            ticketCode: ticketCode || ticket?.ticketId || '',
            details,
            timestamp,
        });
    }
    catch (err) {
        console.error('[StudentConnect] AuditLog write failed:', err?.message || err);
    }
}
