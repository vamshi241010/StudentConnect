import { Types } from 'mongoose';
import { Helpline, Notification, Ticket, UrgentAlert, UrgentLog, User, WELLBEING_CATEGORIES, } from '../models/index.js';
import { evaluateWaveTransition, selectWaveCoordinators } from '../rules/urgentWaveRules.js';
import { getEffectiveUrgentTimers, getSystemSettings } from './settingsService.js';

/**
 * Single pluggable dispatch function so a real telephony provider (e.g. Twilio)
 * can be swapped in behind one abstraction without changing wave logic.
 */
export async function dispatchUrgentRing(params) {
    const { provider = 'simulated', coordinators, alertId, wave } = params;
    if (provider === 'twilio') {
        return;
    }
    console.log(`[StudentConnect Urgent Ring] Alert=${alertId} Wave=${wave} Ringing=${coordinators
        .map((c) => `${c.name} [${c.dutyStatus || 'Available'}]`)
        .join(', ')}`);
}

async function nextTicketCode() {
    const count = await Ticket.countDocuments();
    let n = 1001 + count;
    while (await Ticket.exists({ ticketId: `TKT-${n}` })) {
        n += 1;
    }
    return `TKT-${n}`;
}

export async function startUrgentAlert(params) {
    const { student, description, phone = '', existingTicketId = null, hasDangerFlag = false, } = params;
    const now = new Date();
    const settings = await getSystemSettings();
    const timers = getEffectiveUrgentTimers(settings);

    let ticketDoc = existingTicketId ? await Ticket.findById(existingTicketId) : null;
    if (!ticketDoc) {
        const ticketId = await nextTicketCode();
        ticketDoc = await Ticket.create({
            ticketId,
            student: student._id,
            category: WELLBEING_CATEGORIES[1],
            formAnswers: { source: 'Urgent Reminder', phone },
            urgencyAnswers: { howUrgent: 'today', safeNow: hasDangerFlag ? 'no' : 'not sure' },
            description,
            claimedUrgencyLevel: 4,
            verifiedUrgencyLevel: null,
            urgencyStatus: 'Unreviewed',
            urgencyLevel: 4,
            priorityScore: 1000,
            priorityLabel: 'Critical',
            rankReason: 'Urgent Reminder: immediate coordinator outreach active.',
            hasDangerFlag,
            isEmergencyPinned: false,
            status: 'Pending',
            isUrgentReminder: true,
            lastActivityAt: now,
        });
    }

    const allCoordinators = await User.find({ role: 'coordinator', isActive: true })
        .select('_id userId name phone seniority seniorityRank dutyStatus isActive');

    const wave1Ids = selectWaveCoordinators({
        coordinators: allCoordinators.map((c) => ({
            id: c._id.toString(),
            seniority: c.seniority || 'junior',
            seniorityRank: c.seniorityRank ?? 999,
            dutyStatus: c.dutyStatus || 'Available',
            isActive: c.isActive,
        })),
        wave: 1,
        passedIds: [],
        waveSize: timers.waveSize,
    });
    const wave1ObjectIds = wave1Ids.map((id) => new Types.ObjectId(id));

    const alert = await UrgentAlert.create({
        ticket: ticketDoc._id,
        student: student._id,
        description,
        phone: phone || student.phone || '',
        hasDangerFlag,
        status: 'Ringing',
        currentWave: 1,
        waveStartedAt: now,
        ringingCoordinators: wave1ObjectIds,
        passedCoordinators: [],
        startedAt: now,
        helplineShown: true,
    });

    const wave1Targets = allCoordinators.filter((c) => wave1Ids.includes(c._id.toString()));

    await UrgentLog.create({
        alert: alert._id,
        wave: 1,
        coordinatorsRung: wave1Targets.map((c) => ({
            coordinator: c._id,
            name: c.name,
            userId: c.userId,
            dutyStatus: c.dutyStatus || 'Available',
        })),
        passedCoordinators: [],
        outcome: 'ringing',
        timestamp: now,
    });

    const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
    if (admins.length > 0) {
        await Notification.insertMany(admins.map((a) => ({
            user: a._id,
            ticketId: ticketDoc.ticketId,
            alertId: alert._id.toString(),
            message: `Urgent Reminder started by ${student.name} (${ticketDoc.ticketId}) — Wave 1 ringing.`,
            type: 'urgent',
        })));
    }

    await dispatchUrgentRing({
        provider: 'simulated',
        coordinators: wave1Targets.map((c) => ({ _id: c._id, name: c.name, phone: c.phone || '', dutyStatus: c.dutyStatus })),
        alertId: alert._id.toString(),
        wave: 1,
        description,
    });

    return { alert, ticket: ticketDoc, timers };
}

export async function processUrgentWaves() {
    const now = new Date();
    const ringingAlerts = await UrgentAlert.find({ status: 'Ringing' });
    if (ringingAlerts.length === 0)
        return;

    const [settings, allCoordinators, admins] = await Promise.all([
        getSystemSettings(),
        User.find({ role: 'coordinator', isActive: true }).select('_id userId name phone seniority seniorityRank dutyStatus isActive'),
        User.find({ role: 'admin', isActive: true }).select('_id'),
    ]);
    const timers = getEffectiveUrgentTimers(settings);
    const juniors = allCoordinators.filter((c) => c.seniority === 'junior');

    for (const alert of ringingAlerts) {
        const decision = evaluateWaveTransition({
            startedAt: alert.startedAt,
            waveStartedAt: alert.waveStartedAt,
            currentWave: alert.currentWave,
            now,
            waveSeconds: timers.waveSeconds,
            timeoutSeconds: timers.timeoutSeconds,
        });

        if (decision.timedOut) {
            const updated = await UrgentAlert.findOneAndUpdate({ _id: alert._id, status: 'Ringing' }, {
                $set: {
                    status: 'TimedOut',
                    timedOutAt: now,
                    helplineShown: true,
                    ringingCoordinators: [],
                },
            }, { new: true });
            if (!updated)
                continue;

            await UrgentLog.create({
                alert: updated._id,
                wave: updated.currentWave,
                coordinatorsRung: [],
                passedCoordinators: updated.passedCoordinators || [],
                outcome: 'timed_out',
                responseTimeSeconds: Math.round((now.getTime() - new Date(updated.startedAt).getTime()) / 1000),
                timestamp: now,
            });

            let ticketCode = '';
            if (updated.ticket) {
                const ticket = await Ticket.findByIdAndUpdate(updated.ticket, {
                    $set: {
                        isEmergencyPinned: true,
                        urgencyLevel: 4,
                        priorityScore: 1000,
                        rankReason: 'Emergency Fallback: urgent alert timed out; pinned at top until accepted.',
                    },
                }, { new: true });
                ticketCode = ticket?.ticketId || '';
            }

            const notifications = [];
            for (const a of admins) {
                notifications.push({
                    user: a._id,
                    ticketId: ticketCode,
                    alertId: updated._id.toString(),
                    message: `Urgent alert not answered (${ticketCode || 'Urgent'}). Fallback activated & pinned to top.`,
                    type: 'urgent',
                });
            }
            for (const j of juniors.length > 0 ? juniors : allCoordinators) {
                notifications.push({
                    user: j._id,
                    ticketId: ticketCode,
                    alertId: updated._id.toString(),
                    message: `Unanswered Urgent Alert (${ticketCode || 'Urgent'}) is pinned as Emergency in All Requests.`,
                    type: 'urgent',
                });
            }
            notifications.push({
                user: updated.student,
                ticketId: ticketCode,
                alertId: updated._id.toString(),
                message: 'No coordinator answered within the limit. Please use the campus & national helplines shown; your request remains pinned as Emergency.',
                type: 'urgent',
            });
            await Notification.insertMany(notifications);
            continue;
        }

        if (decision.waveChanged) {
            const nextTargets = selectWaveCoordinators({
                coordinators: allCoordinators.map((c) => ({
                    id: c._id.toString(),
                    seniority: c.seniority || 'junior',
                    seniorityRank: c.seniorityRank ?? 999,
                    dutyStatus: c.dutyStatus || 'Available',
                    isActive: c.isActive,
                })),
                wave: decision.nextWave,
                passedIds: (alert.passedCoordinators || []).map((p) => p.toString()),
                waveSize: timers.waveSize,
            });

            await UrgentAlert.updateOne({ _id: alert._id, status: 'Ringing' }, {
                $set: {
                    currentWave: decision.nextWave,
                    waveStartedAt: now,
                    ringingCoordinators: nextTargets.map((id) => new Types.ObjectId(id)),
                },
            });

            const targetDocs = allCoordinators.filter((c) => nextTargets.includes(c._id.toString()));

            await UrgentLog.create({
                alert: alert._id,
                wave: decision.nextWave,
                coordinatorsRung: targetDocs.map((c) => ({
                    coordinator: c._id,
                    name: c.name,
                    userId: c.userId,
                    dutyStatus: c.dutyStatus || 'Available',
                })),
                passedCoordinators: alert.passedCoordinators || [],
                outcome: 'wave_advanced',
                timestamp: now,
            });

            await dispatchUrgentRing({
                provider: 'simulated',
                coordinators: targetDocs.map((c) => ({ _id: c._id, name: c.name, phone: c.phone || '', dutyStatus: c.dutyStatus })),
                alertId: alert._id.toString(),
                wave: decision.nextWave,
                description: alert.description,
            });
        }
    }
}

export async function getAllHelplines() {
    return Helpline.find().sort({ order: 1, name: 1 });
}
