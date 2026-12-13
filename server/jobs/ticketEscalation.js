import cron from 'node-cron';
import { Notification, SubTask, Ticket, User } from '../models/index.js';
import { env } from '../config/env.js';
import { evaluatePendingTicketEscalation, findBlockingSubTask } from '../rules/escalationRules.js';
import { recomputePriorityWithLevel } from '../rules/urgencyRules.js';
import { getSystemSettings } from '../services/settingsService.js';
import { recordAuditLog } from '../services/auditService.js';

let started = false;

export async function runEscalationSweep(now = new Date()) {
    const settings = await getSystemSettings();
    const limits = {
        4: settings.escalationLevel4Minutes,
        3: settings.escalationLevel3Minutes,
        2: settings.escalationLevel2Minutes,
        1: settings.escalationLevel1Minutes,
    };
    const stage2Multiplier = settings.stage2Multiplier || 2;
    const subTaskIdleMs = Math.max(1, settings.subTaskIdleMinutes || 15) * 60_000;
    const acceptedIdleMs = Math.max(1, settings.acceptedIdleMinutes || 30) * 60_000;

    const [pendingTickets, openAcceptedTickets, openSubTasks, seniors, admins] = await Promise.all([
        Ticket.find({ status: 'Pending' }).populate('student', 'honourScore'),
        Ticket.find({ status: { $in: ['Accepted', 'In Progress'] }, acceptedBy: { $ne: null } }),
        SubTask.find({ status: { $in: ['Pending', 'Accepted'] }, consentApproved: true }).populate('ticket', 'ticketId category'),
        User.find({ role: 'coordinator', seniority: 'senior', isActive: true }).select('_id category name'),
        User.find({ role: 'admin', isActive: true }).select('_id name'),
    ]);

    // 1. Pending ticket escalations (Stage 1: category seniors, Stage 2: admin + all seniors)
    for (const ticket of pendingTickets) {
        const evalEsc = evaluatePendingTicketEscalation({
            createdAt: ticket.createdAt,
            urgencyLevel: ticket.urgencyLevel,
            now,
            limits,
            alreadyEscalated: Boolean(ticket.escalated),
            alreadyStage2: Boolean(ticket.escalatedStage2),
            stage2Multiplier,
        });

        if (evalEsc.triggerStage1) {
            const nextLevel = Math.min(4, (ticket.urgencyLevel || 2) + 1);
            const honourScore = ticket.student?.honourScore ?? 100;
            const recomputed = recomputePriorityWithLevel({
                level: nextLevel,
                honourScore,
                note: `Auto-escalated after ${evalEsc.limitMinutes}m without acceptance`,
                escalated: true,
            });
            ticket.urgencyLevel = recomputed.urgencyLevel;
            ticket.priorityScore = Math.max(ticket.priorityScore + 25, recomputed.priorityScore);
            ticket.priorityLabel = recomputed.priorityLabel;
            ticket.rankReason = recomputed.rankReason;
            ticket.escalated = true;
            ticket.escalatedAt = now;
            await ticket.save();

            const categorySeniors = seniors.filter((s) => s.category === ticket.category);
            if (categorySeniors.length > 0) {
                await Notification.insertMany(categorySeniors.map((s) => ({
                    user: s._id,
                    ticketId: ticket.ticketId,
                    message: `Escalated: ${ticket.ticketId} (${ticket.category}) waiting over ${evalEsc.limitMinutes} min. Priority raised.`,
                    type: 'urgent',
                })));
            }
            await recordAuditLog({
                action: 'escalated',
                ticket: ticket._id,
                ticketCode: ticket.ticketId,
                details: `Pending ticket auto-escalated to Stage 1 (${ticket.category} seniors notified).`,
            });
        }

        if (evalEsc.triggerStage2) {
            ticket.escalated = true;
            ticket.escalatedAt = ticket.escalatedAt || now;
            ticket.escalatedStage2 = true;
            ticket.escalatedStage2At = now;
            await ticket.save();

            const allTargets = [...admins, ...seniors];
            if (allTargets.length > 0) {
                await Notification.insertMany(allTargets.map((u) => ({
                    user: u._id,
                    ticketId: ticket.ticketId,
                    message: `Stage 2 Escalation: ${ticket.ticketId} (${ticket.category}) remains unaccepted. Admin & all senior coordinators alerted.`,
                    type: 'urgent',
                })));
            }
            await recordAuditLog({
                action: 'escalated',
                ticket: ticket._id,
                ticketCode: ticket.ticketId,
                details: `Pending ticket escalated to Stage 2 (Admin and all category seniors alerted).`,
            });
        }
    }

    // 2. SubTask dependency-aware inactivity escalation
    if (openSubTasks.length > 0) {
        const byTicket = new Map();
        for (const st of openSubTasks) {
            const tid = String(st.ticket?._id || st.ticket);
            if (!byTicket.has(tid))
                byTicket.set(tid, []);
            byTicket.get(tid).push(st);
        }

        for (const [tid, list] of byTicket.entries()) {
            const allForTicket = await SubTask.find({ ticket: tid });
            for (const st of list) {
                const lastAct = new Date(st.lastActivityAt || st.updatedAt || st.createdAt).getTime();
                const idleMs = now.getTime() - lastAct;
                if (idleMs < subTaskIdleMs)
                    continue;

                // Walk waitsFor chain so only the actual blocking SubTask is highlighted & escalated
                const blocker = findBlockingSubTask(allForTicket, st._id);
                if (!blocker)
                    continue;

                const blockerIdStr = String(blocker._id);
                const blockerIdleMs = now.getTime() - new Date(blocker.lastActivityAt || blocker.updatedAt || blocker.createdAt).getTime();
                if (blockerIdStr !== String(st._id) && blockerIdleMs < subTaskIdleMs) {
                    continue;
                }

                const ticketCode = st.ticket?.ticketId || '';
                if (!blocker.escalated) {
                    await SubTask.updateOne({ _id: blocker._id }, {
                        $set: { escalated: true, escalatedAt: now, isBlocking: true },
                    });
                    // Clear isBlocking on downstream non-root items on same ticket
                    await SubTask.updateMany({ ticket: tid, _id: { $ne: blocker._id }, isBlocking: true }, { $set: { isBlocking: false } });

                    const notifyIds = new Set();
                    if (blocker.acceptedBy)
                        notifyIds.add(String(blocker.acceptedBy));
                    if (blocker.requestedBy)
                        notifyIds.add(String(blocker.requestedBy));
                    if (!blocker.acceptedBy) {
                        for (const s of seniors.filter((c) => c.category === blocker.category)) {
                            notifyIds.add(String(s._id));
                        }
                    }
                    if (notifyIds.size > 0) {
                        await Notification.insertMany(Array.from(notifyIds).map((uid) => ({
                            user: uid,
                            ticketId: ticketCode,
                            message: `SubTask escalated (${blocker.category}) on ${ticketCode}: blocking progress due to inactivity.`,
                            type: 'warning',
                        })));
                    }
                    await recordAuditLog({
                        action: 'escalated',
                        ticket: tid,
                        ticketCode,
                        details: `Blocking SubTask (${blocker.category}) escalated due to inactivity.`,
                    });
                }
                else if (!blocker.escalatedAdminNotified && blockerIdleMs >= subTaskIdleMs * stage2Multiplier) {
                    await SubTask.updateOne({ _id: blocker._id }, { $set: { escalatedAdminNotified: true } });
                    if (admins.length > 0) {
                        await Notification.insertMany(admins.map((a) => ({
                            user: a._id,
                            ticketId: ticketCode,
                            message: `Blocking SubTask (${blocker.category}) on ${ticketCode} still inactive — Admin notified.`,
                            type: 'urgent',
                        })));
                    }
                }
            }
        }
    }

    // 3. Accepted ticket inactivity reminders (Owner -> Admin)
    for (const ticket of openAcceptedTickets) {
        const lastAct = new Date(ticket.lastActivityAt || ticket.acceptedAt || ticket.createdAt).getTime();
        const idleMs = now.getTime() - lastAct;
        const reminderCount = ticket.acceptedIdleReminderCount || 0;
        if (reminderCount === 0 && idleMs >= acceptedIdleMs && ticket.acceptedBy) {
            ticket.acceptedIdleReminderCount = 1;
            await ticket.save();
            await Notification.create({
                user: ticket.acceptedBy,
                ticketId: ticket.ticketId,
                message: `Reminder: ${ticket.ticketId} has had no logged activity for over ${settings.acceptedIdleMinutes} minutes.`,
                type: 'warning',
            });
        }
        else if (reminderCount === 1 && idleMs >= acceptedIdleMs * stage2Multiplier) {
            ticket.acceptedIdleReminderCount = 2;
            await ticket.save();
            if (admins.length > 0) {
                await Notification.insertMany(admins.map((a) => ({
                    user: a._id,
                    ticketId: ticket.ticketId,
                    message: `Accepted case ${ticket.ticketId} has remained inactive after owner reminder.`,
                    type: 'urgent',
                })));
            }
        }
    }
}

export function startTicketEscalationJob() {
    if (started)
        return;
    started = true;
    const schedule = env.DEMO_MODE ? '*/30 * * * * *' : '*/2 * * * *';
    cron.schedule(schedule, async () => {
        try {
            await runEscalationSweep();
        }
        catch (err) {
            console.error('[StudentConnect] Ticket escalation job error:', err);
        }
    });
}
