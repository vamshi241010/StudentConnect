import { Types } from 'mongoose';
import { Helpline, HonourEvent, HonourRequest, Notification, Ticket, UrgentAlert, UrgentLog, User, } from '../models/index.js';
import { evaluateDangerTrigger } from '../rules/crisisRules.js';
import { evaluateFalseAlertAction, MAX_HONOUR_PENALTY_POINTS } from '../rules/honourRules.js';
import { getAllHelplines, startUrgentAlert } from '../services/urgentNotifier.js';
import { getEffectiveUrgentTimers, getSystemSettings } from '../services/settingsService.js';
import { recordAuditLog } from '../services/auditService.js';

export async function createUrgent(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    if (!description || description.length < 4) {
        res.status(400).json({ error: 'Please enter a short description of what is happening right now.' });
        return;
    }
    const danger = evaluateDangerTrigger({ description, safeNow: 'no' });
    const [{ alert, ticket, timers }, helplines] = await Promise.all([
        startUrgentAlert({
            student: req.user,
            description,
            phone,
            hasDangerFlag: danger.matchedKeywords.length > 0,
        }),
        getAllHelplines(),
    ]);
    res.status(201).json({
        alert,
        ticket,
        helplines,
        waveSize: timers.waveSize,
        waveSeconds: timers.waveSeconds,
        timeoutSeconds: timers.timeoutSeconds,
    });
}

export async function getUrgentStatus(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const id = String(req.params.id || '');
    if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid urgent alert ID.' });
        return;
    }
    const [alert, settings, helplines, logs] = await Promise.all([
        UrgentAlert.findById(id)
            .populate('acceptedBy', 'name userId phone category seniority dutyStatus')
            .populate('ticket', 'ticketId status category'),
        getSystemSettings(),
        getAllHelplines(),
        UrgentLog.find({ alert: id }).sort({ timestamp: 1 }),
    ]);
    if (!alert) {
        res.status(404).json({ error: 'Urgent alert not found.' });
        return;
    }
    if (req.user.role === 'student' && alert.student.toString() !== req.user._id.toString()) {
        res.status(403).json({ error: 'Forbidden.' });
        return;
    }
    const timers = getEffectiveUrgentTimers(settings);
    res.json({
        alert,
        helplines,
        logs,
        waveSize: timers.waveSize,
        waveSeconds: timers.waveSeconds,
        timeoutSeconds: timers.timeoutSeconds,
    });
}

export async function getIncomingUrgentAlerts(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const [alerts, settings] = await Promise.all([
        UrgentAlert.find({
            status: 'Ringing',
            ringingCoordinators: req.user._id,
            passedCoordinators: { $ne: req.user._id },
        })
            .populate('student', 'name userId phone honourScore')
            .populate('ticket', 'ticketId category status identityVisibility')
            .sort({ startedAt: 1 }),
        getSystemSettings(),
    ]);
    const timers = getEffectiveUrgentTimers(settings);
    res.json({
        alerts,
        waveSize: timers.waveSize,
        waveSeconds: timers.waveSeconds,
        timeoutSeconds: timers.timeoutSeconds,
    });
}

export async function acceptUrgentAlert(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const id = String(req.params.id || '');
    if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid alert ID.' });
        return;
    }
    const now = new Date();
    const updated = await UrgentAlert.findOneAndUpdate({ _id: id, status: { $in: ['Ringing', 'TimedOut'] }, acceptedBy: null }, {
        $set: {
            status: 'Accepted',
            acceptedBy: req.user._id,
            acceptedAt: now,
            ringingCoordinators: [],
        },
    }, { new: true }).populate('student', 'name userId phone');
    if (!updated) {
        res.status(409).json({ error: 'Another coordinator has already accepted this urgent alert.' });
        return;
    }
    await User.updateOne({ _id: req.user._id }, { $set: { lastActiveAt: now } });

    const responseTimeSeconds = Math.max(1, Math.round((now.getTime() - new Date(updated.startedAt).getTime()) / 1000));
    await UrgentLog.create({
        alert: updated._id,
        wave: updated.currentWave,
        coordinatorsRung: [],
        passedCoordinators: updated.passedCoordinators || [],
        outcome: 'accepted',
        acceptedBy: req.user._id,
        responseTimeSeconds,
        timestamp: now,
    });

    let ticket = updated.ticket ? await Ticket.findById(updated.ticket) : null;
    if (ticket) {
        ticket.status = 'Accepted';
        ticket.acceptedBy = req.user._id;
        ticket.acceptedAt = now;
        ticket.firstResponseAt = ticket.firstResponseAt || now;
        ticket.lastActivityAt = now;
        ticket.isEmergencyPinned = false;
        if (req.user.category) {
            ticket.category = req.user.category;
        }
        await ticket.save();
    }

    await recordAuditLog({
        actor: req.user,
        action: 'accepted',
        ticket: ticket?._id || null,
        ticketCode: ticket?.ticketId || '',
        details: `Accepted urgent alert in Wave ${updated.currentWave} (${responseTimeSeconds}s).`,
    });

    const contactPhone = req.user.phone || 'Campus Emergency Desk';
    await Notification.create({
        user: updated.student._id,
        ticketId: ticket?.ticketId || '',
        alertId: updated._id.toString(),
        message: `A coordinator is responding: ${req.user.name} (${contactPhone}).`,
        type: 'urgent',
    });
    const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
    if (admins.length > 0) {
        await Notification.insertMany(admins.map((a) => ({
            user: a._id,
            ticketId: ticket?.ticketId || '',
            alertId: updated._id.toString(),
            message: `Urgent alert accepted by ${req.user.name} (Wave ${updated.currentWave}).`,
            type: 'urgent',
        })));
    }
    res.json({ alert: updated, ticket });
}

export async function passUrgentAlert(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const id = String(req.params.id || '');
    if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid alert ID.' });
        return;
    }
    await UrgentAlert.updateOne({ _id: id, status: 'Ringing' }, {
        $addToSet: { passedCoordinators: req.user._id },
        $pull: { ringingCoordinators: req.user._id },
    });
    await UrgentLog.updateOne({ alert: id, outcome: { $in: ['ringing', 'wave_advanced'] } }, {
        $addToSet: { passedCoordinators: req.user._id },
    });
    await User.updateOne({ _id: req.user._id }, { $set: { lastActiveAt: new Date() } });
    res.json({ ok: true });
}

export async function markFalseUrgentAlert(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const id = String(req.params.id || '');
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const points = Number(req.body?.points || 10);
    if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid alert ID.' });
        return;
    }
    if (!description || description.length < 5) {
        res.status(400).json({ error: 'Please explain why this alert is being flagged for review.' });
        return;
    }
    let alert = await UrgentAlert.findById(id);
    if (!alert) {
        alert = await UrgentAlert.findOne({ ticket: id });
    }
    if (!alert) {
        res.status(404).json({ error: 'Urgent alert not found.' });
        return;
    }
    const ticket = alert.ticket ? await Ticket.findById(alert.ticket) : null;
    const [student, priorWarningCount] = await Promise.all([
        User.findById(alert.student),
        HonourEvent.countDocuments({ student: alert.student, kind: 'warning' }),
    ]);

    const decision = evaluateFalseAlertAction({
        priorWarningCount,
        ticket,
        alert,
    });

    if (decision.action === 'blocked') {
        res.status(400).json({ error: decision.reason });
        return;
    }

    alert.falseAlertMarked = true;

    if (decision.action === 'warning_only') {
        alert.falseAlertOutcome = 'warning_only';
        await alert.save();
        const currentScore = student?.honourScore ?? 100;
        const warningEvent = await HonourEvent.create({
            student: alert.student,
            ticket: alert.ticket,
            kind: 'warning',
            change: 0,
            previousScore: currentScore,
            newScore: currentScore,
            reason: `First false urgent alert gentle warning (0 points deducted): ${description}`,
            actor: req.user.name,
        });
        await Notification.create({
            user: alert.student,
            ticketId: ticket?.ticketId || '',
            alertId: alert._id.toString(),
            title: 'Friendly Urgent Alert Reminder',
            message: 'Your recent urgent alert was reviewed as non-urgent. Because this is your first notice, no points were deducted. Urgent alerts are reserved for immediate emergencies.',
            type: 'warning',
        });
        await recordAuditLog({
            actor: req.user,
            action: 'false_alert_marked',
            ticket: ticket?._id || null,
            ticketCode: ticket?.ticketId || '',
            details: `First false alert logged as gentle warning only (0 penalty).`,
        });
        res.status(201).json({
            warningOnly: true,
            warningEvent,
            alert,
            message: 'First false alert policy: gentle warning sent to student with zero score deduction.',
        });
        return;
    }

    alert.falseAlertOutcome = 'honour_requested';
    await alert.save();

    const clampedPoints = Math.min(MAX_HONOUR_PENALTY_POINTS, Math.max(1, Math.round(points)));
    const honourRequest = await HonourRequest.create({
        student: alert.student,
        coordinator: req.user._id,
        ticket: alert.ticket,
        urgentAlert: alert._id,
        points: clampedPoints,
        description: `Repeated false urgent alert review (${priorWarningCount} prior warning): ${description}`,
        status: 'Pending',
    });

    const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
    if (admins.length > 0) {
        await Notification.insertMany(admins.map((a) => ({
            user: a._id,
            ticketId: ticket?.ticketId || '',
            alertId: alert._id.toString(),
            message: `${req.user.name} requested a -${clampedPoints} honour review for repeated false urgent alert.`,
            type: 'honour',
        })));
    }

    await recordAuditLog({
        actor: req.user,
        action: 'honour_requested',
        ticket: ticket?._id || null,
        ticketCode: ticket?.ticketId || '',
        details: `Requested -${clampedPoints} pts (capped at 10) for repeated false urgent alert.`,
    });

    res.status(201).json({
        warningOnly: false,
        honourRequest,
        alert,
        message: `Submitted -${clampedPoints} honour decrease request to Admin for approval.`,
    });
}

export async function listHelplines(_req, res) {
    const helplines = await Helpline.find().sort({ order: 1, name: 1 });
    res.json({ helplines });
}
