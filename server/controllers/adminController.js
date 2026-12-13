import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { Appeal, AuditLog, Helpline, HonourEvent, HonourRequest, Notification, SubTask, Ticket, UrgentAlert, UrgentLog, User, WELLBEING_CATEGORIES, } from '../models/index.js';
import { env } from '../config/env.js';
import { computeHonourDecrease, evaluatePenaltyProtection } from '../rules/honourRules.js';
import { generateTemporaryPassword } from '../rules/passwordRules.js';
import { sendCredentialEmail } from '../services/emailService.js';
import { getSystemSettings } from '../services/settingsService.js';
import { recordAuditLog } from '../services/auditService.js';
import { serializeUser } from './authController.js';

async function generateCoordinatorId() {
    const count = await User.countDocuments({ role: 'coordinator' });
    let n = 101 + count;
    while (await User.exists({ userId: `CRD-${n}` })) {
        n += 1;
    }
    return `CRD-${n}`;
}

export async function getAdminOverview(_req, res) {
    const [tickets, coordinators, escalatedSubTasks] = await Promise.all([
        Ticket.find().select('status category acceptedBy createdAt resolvedAt escalated escalatedStage2'),
        User.find({ role: 'coordinator' }).select('name userId category seniority isActive dutyStatus'),
        SubTask.countDocuments({ escalated: true, status: { $in: ['Pending', 'Accepted'] } }),
    ]);
    const total = tickets.length;
    const pending = tickets.filter((t) => t.status === 'Pending').length;
    const accepted = tickets.filter((t) => t.status === 'Accepted' || t.status === 'In Progress').length;
    const solved = tickets.filter((t) => t.status === 'Resolved').length;
    const blocked = tickets.filter((t) => t.status === 'Blocked').length;
    const escalatedTickets = tickets.filter((t) => t.escalated).length;
    const escalatedTotal = escalatedTickets + escalatedSubTasks;

    const solvedMap = new Map();
    for (const t of tickets) {
        if (t.status === 'Resolved' && t.acceptedBy) {
            const k = t.acceptedBy.toString();
            solvedMap.set(k, (solvedMap.get(k) || 0) + 1);
        }
    }
    const solvedByCoordinator = coordinators.map((c) => ({
        id: c._id.toString(),
        name: c.name.replace(' (Demo)', ''),
        category: c.category,
        solved: solvedMap.get(c._id.toString()) || 0,
    }));

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    const byMonth = Array.from({ length: 6 }, (_, idx) => {
        const d = new Date(now.getFullYear(), now.getMonth() - (5 - idx), 1);
        const label = monthNames[d.getMonth()];
        const monthList = tickets.filter((t) => {
            const c = new Date(t.createdAt);
            return c.getFullYear() === d.getFullYear() && c.getMonth() === d.getMonth();
        });
        return {
            month: label,
            tickets: monthList.length,
            resolved: monthList.filter((t) => t.status === 'Resolved').length,
        };
    });

    const byStatus = [
        { name: 'Pending', value: pending },
        { name: 'In Progress', value: accepted },
        { name: 'Resolved', value: solved },
        { name: 'Blocked', value: blocked },
    ];

    res.json({
        stats: {
            total,
            pending,
            inProgress: accepted,
            solved,
            blocked,
            escalatedTickets,
            escalatedSubTasks,
            escalatedTotal,
        },
        solvedByCoordinator,
        byMonth,
        byStatus,
    });
}

export async function getAdminDepartments(_req, res) {
    const [tickets, subTasks] = await Promise.all([
        Ticket.find().select('category status escalated'),
        SubTask.find().select('category status escalated'),
    ]);
    const departments = WELLBEING_CATEGORIES.map((category) => {
        const list = tickets.filter((t) => t.category === category);
        const stList = subTasks.filter((s) => s.category === category);
        return {
            category,
            total: list.length,
            pending: list.filter((t) => t.status === 'Pending').length,
            accepted: list.filter((t) => t.status === 'Accepted' || t.status === 'In Progress').length,
            resolved: list.filter((t) => t.status === 'Resolved').length,
            blocked: list.filter((t) => t.status === 'Blocked').length,
            escalated: list.filter((t) => t.escalated).length + stList.filter((s) => s.escalated).length,
            subTasks: stList.length,
        };
    });
    res.json({ departments });
}

export async function getAdminHonourRequests(_req, res) {
    const [requests, appeals, warnings] = await Promise.all([
        HonourRequest.find()
            .populate('student', 'name userId email honourScore')
            .populate('coordinator', 'name userId category')
            .populate('ticket', 'ticketId category status hasDangerFlag')
            .populate('decidedBy', 'name userId')
            .sort({ status: -1, createdAt: -1 }),
        Appeal.find()
            .populate('student', 'name userId email honourScore')
            .populate('ticket', 'ticketId category status')
            .populate('honourEvent', 'change reason previousScore newScore')
            .sort({ status: -1, createdAt: -1 }),
        HonourEvent.find({ kind: 'warning' })
            .populate('student', 'name userId honourScore')
            .populate('ticket', 'ticketId category')
            .sort({ createdAt: -1 })
            .limit(40),
    ]);
    requests.sort((a, b) => (a.status === 'Pending' ? -1 : b.status === 'Pending' ? 1 : 0));
    appeals.sort((a, b) => (a.status === 'Pending' ? -1 : b.status === 'Pending' ? 1 : 0));
    res.json({ requests, appeals, warnings });
}

export async function decideHonourRequest(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const id = String(req.params.id || '');
    const decision = req.body?.decision === 'Approved' ? 'Approved' : 'Rejected';
    const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim() : '';
    if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid request ID.' });
        return;
    }
    const requestDoc = await HonourRequest.findById(id)
        .populate('ticket')
        .populate('urgentAlert');
    if (!requestDoc) {
        res.status(404).json({ error: 'Honour request not found.' });
        return;
    }
    if (requestDoc.status !== 'Pending') {
        res.status(400).json({ error: 'This request has already been decided.' });
        return;
    }
    const student = await User.findById(requestDoc.student);
    if (!student) {
        res.status(404).json({ error: 'Student not found.' });
        return;
    }
    const ticketObj = requestDoc.ticket && typeof requestDoc.ticket === 'object' ? requestDoc.ticket : null;
    const alertObj = requestDoc.urgentAlert && typeof requestDoc.urgentAlert === 'object' ? requestDoc.urgentAlert : null;

    if (decision === 'Approved') {
        const result = computeHonourDecrease({
            currentScore: student.honourScore ?? 100,
            points: requestDoc.points,
            hasDangerFlag: Boolean(ticketObj?.hasDangerFlag || alertObj?.hasDangerFlag),
            ticket: ticketObj,
            alert: alertObj,
        });
        if (!result.allowed) {
            res.status(400).json({ error: result.message });
            return;
        }
        const previousScore = student.honourScore ?? 100;
        student.honourScore = result.newScore;
        await student.save();
        await HonourEvent.create({
            student: student._id,
            ticket: ticketObj?._id || null,
            honourRequest: requestDoc._id,
            kind: 'penalty',
            change: result.appliedDelta,
            previousScore,
            newScore: result.newScore,
            reason: requestDoc.description,
            actor: req.user.name,
        });
        await Notification.create({
            user: student._id,
            ticketId: ticketObj?.ticketId || '',
            message: `Honour Score adjusted by ${result.appliedDelta} points (${result.newScore}/100). Reason: ${requestDoc.description}. You may submit an appeal from your Profile.`,
            type: 'honour',
        });
    }
    else {
        await Notification.create({
            user: requestDoc.coordinator,
            ticketId: ticketObj?.ticketId || '',
            message: `Admin rejected your honour decrease request for ${student.name}.${adminNote ? ` Note: ${adminNote}` : ''}`,
            type: 'honour',
        });
    }

    requestDoc.status = decision;
    requestDoc.decidedBy = req.user._id;
    requestDoc.decidedAt = new Date();
    requestDoc.adminNote = adminNote;
    await requestDoc.save();

    await recordAuditLog({
        actor: req.user,
        action: 'honour_decided',
        ticket: ticketObj?._id || null,
        ticketCode: ticketObj?.ticketId || '',
        details: `Honour decrease request ${decision} for ${student.userId} (-${requestDoc.points} pts).`,
    });

    res.json({ request: requestDoc, studentHonourScore: student.honourScore });
}

export async function decideAppeal(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const id = String(req.params.id || '');
    const decision = req.body?.decision === 'Approved' ? 'Approved' : 'Rejected';
    const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim() : '';
    if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid appeal ID.' });
        return;
    }
    const appeal = await Appeal.findById(id);
    if (!appeal) {
        res.status(404).json({ error: 'Appeal not found.' });
        return;
    }
    if (appeal.status !== 'Pending') {
        res.status(400).json({ error: 'Appeal already decided.' });
        return;
    }
    const student = await User.findById(appeal.student);
    if (decision === 'Approved' && student) {
        if (appeal.type === 'honour_decrease' && appeal.honourEvent) {
            const ev = await HonourEvent.findById(appeal.honourEvent);
            if (ev && ev.change < 0) {
                const restore = Math.abs(ev.change);
                const prev = student.honourScore ?? 100;
                const next = Math.min(100, prev + restore);
                student.honourScore = next;
                await student.save();
                await HonourEvent.create({
                    student: student._id,
                    ticket: appeal.ticket,
                    kind: 'restoration',
                    change: next - prev,
                    previousScore: prev,
                    newScore: next,
                    reason: `Appeal approved: restored +${next - prev} points.${adminNote ? ` (${adminNote})` : ''}`,
                    actor: req.user.name,
                });
            }
        }
        else if (appeal.type === 'blocked_ticket' && appeal.ticket) {
            await Ticket.updateOne({ _id: appeal.ticket }, { $set: { status: 'Pending', acceptedBy: null, acceptedAt: null, blockedReason: '' } });
        }
    }
    appeal.status = decision;
    appeal.decidedBy = req.user._id;
    appeal.decidedAt = new Date();
    appeal.adminNote = adminNote;
    await appeal.save();

    if (student) {
        await Notification.create({
            user: student._id,
            message: `Your appeal was ${decision.toLowerCase()} by Admin.${adminNote ? ` Note: ${adminNote}` : ''}`,
            type: 'honour',
        });
    }

    await recordAuditLog({
        actor: req.user,
        action: 'honour_decided',
        ticket: appeal.ticket || null,
        details: `Appeal (${appeal.type}) marked ${decision} for student ${student?.userId || ''}.`,
    });

    res.json({ appeal });
}

export async function listCoordinators(_req, res) {
    const [coordinators, tickets] = await Promise.all([
        User.find({ role: 'coordinator' })
            .select('-passwordHash')
            .sort({ isActive: -1, seniorityRank: 1, name: 1 }),
        Ticket.find()
            .populate('acceptedBy', 'name userId category')
            .select('ticketId category status urgencyLevel acceptedBy acceptedAt firstResponseAt createdAt escalated'),
    ]);

    const workloadMap = new Map();
    const responseTimesMap = new Map();
    for (const t of tickets) {
        const ownerId = t.acceptedBy?._id?.toString() || (t.acceptedBy ? t.acceptedBy.toString() : null);
        if (!ownerId)
            continue;
        if (t.status === 'Accepted' || t.status === 'In Progress') {
            workloadMap.set(ownerId, (workloadMap.get(ownerId) || 0) + 1);
        }
        const firstRes = t.firstResponseAt || t.acceptedAt;
        if (firstRes) {
            const mins = Math.max(1, Math.round((new Date(firstRes).getTime() - new Date(t.createdAt).getTime()) / 60_000));
            if (!responseTimesMap.has(ownerId))
                responseTimesMap.set(ownerId, []);
            responseTimesMap.get(ownerId).push(mins);
        }
    }

    const enriched = coordinators.map((c) => {
        const cid = c._id.toString();
        const times = responseTimesMap.get(cid) || [];
        const avgResponseMinutes = times.length > 0
            ? Math.round(times.reduce((sum, n) => sum + n, 0) / times.length)
            : null;
        return {
            ...serializeUser(c),
            openCases: workloadMap.get(cid) || 0,
            avgResponseMinutes,
        };
    });

    const reassignableTickets = tickets
        .filter((t) => ['Pending', 'Accepted', 'In Progress'].includes(t.status))
        .map((t) => ({
            _id: t._id,
            ticketId: t.ticketId,
            category: t.category,
            status: t.status,
            urgencyLevel: t.urgencyLevel,
            escalated: Boolean(t.escalated),
            acceptedBy: t.acceptedBy
                ? { id: t.acceptedBy._id?.toString(), name: t.acceptedBy.name, userId: t.acceptedBy.userId }
                : null,
        }));

    res.json({ coordinators: enriched, reassignableTickets });
}

export async function reassignTicket(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const id = String(req.params.id || '');
    const coordinatorId = typeof req.body?.coordinatorId === 'string' ? req.body.coordinatorId.trim() : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'Balanced workload reassignment by Admin.';
    if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(coordinatorId)) {
        res.status(400).json({ error: 'Please select both a ticket and an active coordinator.' });
        return;
    }
    const [ticket, newOwner] = await Promise.all([
        Ticket.findById(id),
        User.findOne({ _id: coordinatorId, role: 'coordinator', isActive: true }),
    ]);
    if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
    }
    if (!newOwner) {
        res.status(404).json({ error: 'Target coordinator not found or inactive.' });
        return;
    }

    const previousOwnerId = ticket.acceptedBy ? ticket.acceptedBy.toString() : null;
    const now = new Date();
    ticket.acceptedBy = newOwner._id;
    ticket.acceptedAt = ticket.acceptedAt || now;
    ticket.firstResponseAt = ticket.firstResponseAt || now;
    ticket.lastActivityAt = now;
    ticket.status = ticket.status === 'Pending' ? 'Accepted' : ticket.status;
    ticket.isEmergencyPinned = false;
    await ticket.save();

    const notifications = [
        {
            user: newOwner._id,
            ticketId: ticket.ticketId,
            message: `Admin assigned case ${ticket.ticketId} (${ticket.category}) to you. Note: ${reason}`,
            type: 'info',
        },
        {
            user: ticket.student,
            ticketId: ticket.ticketId,
            message: `Your request ${ticket.ticketId} was assigned to ${newOwner.name} for prompt follow-up.`,
            type: 'info',
        },
    ];
    if (previousOwnerId && previousOwnerId !== newOwner._id.toString()) {
        notifications.push({
            user: previousOwnerId,
            ticketId: ticket.ticketId,
            message: `Case ${ticket.ticketId} was reassigned to ${newOwner.name} by Admin.`,
            type: 'info',
        });
    }
    await Notification.insertMany(notifications);

    await recordAuditLog({
        actor: req.user,
        action: 'ticket_reassigned',
        ticket: ticket._id,
        ticketCode: ticket.ticketId,
        details: `Reassigned ${ticket.ticketId} to ${newOwner.name} (${newOwner.userId}). ${reason}`,
    });

    res.json({ ticket });
}

export async function createCoordinator(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    const seniority = req.body?.seniority === 'senior' ? 'senior' : 'junior';
    const seniorityRank = Number(req.body?.seniorityRank || (seniority === 'senior' ? 5 : 20));
    if (!name || !email) {
        res.status(400).json({ error: 'Name and email are required.' });
        return;
    }
    if (!WELLBEING_CATEGORIES.includes(category)) {
        res.status(400).json({ error: 'Please assign one of the 5 well-being categories.' });
        return;
    }
    const existingEmail = await User.findOne({ email });
    if (existingEmail) {
        res.status(409).json({ error: `Email ${email} is already registered.` });
        return;
    }
    const userId = await generateCoordinatorId();
    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(temporaryPassword, 10);
    const coordinator = await User.create({
        userId,
        name,
        email,
        phone,
        passwordHash,
        role: 'coordinator',
        category,
        seniority,
        seniorityRank: Number.isFinite(seniorityRank) ? seniorityRank : 20,
        dutyStatus: 'Available',
        isActive: true,
        mustChangePassword: true,
        honourScore: 100,
        avatarUrl: '/src/assets/images/avatar_staff_advisor_1796925376425.jpg',
        createdBy: req.user._id,
    });
    const emailStatus = await sendCredentialEmail({
        to: email,
        name,
        role: 'coordinator',
        userId,
        temporaryPassword,
        category,
    });
    await recordAuditLog({
        actor: req.user,
        action: 'user_created',
        details: `Created coordinator ${name} (${userId}) in ${category}.`,
    });
    res.status(201).json({
        coordinator: serializeUser(coordinator),
        emailStatus,
        ...(env.DEMO_MODE
            ? {
                demoCredentials: {
                    userId,
                    temporaryPassword,
                    email,
                    category,
                },
            }
            : {}),
    });
}

export async function updateCoordinator(req, res) {
    const id = String(req.params.id || '');
    if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid coordinator ID.' });
        return;
    }
    const coordinator = await User.findOne({ _id: id, role: 'coordinator' });
    if (!coordinator) {
        res.status(404).json({ error: 'Coordinator not found.' });
        return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
        coordinator.name = req.body.name.trim();
    }
    if (typeof req.body?.email === 'string' && req.body.email.trim()) {
        coordinator.email = req.body.email.trim().toLowerCase();
    }
    if (typeof req.body?.phone === 'string') {
        coordinator.phone = req.body.phone.trim();
    }
    if (typeof req.body?.category === 'string' &&
        WELLBEING_CATEGORIES.includes(req.body.category)) {
        coordinator.category = req.body.category;
    }
    if (req.body?.seniority === 'senior' || req.body?.seniority === 'junior') {
        coordinator.seniority = req.body.seniority;
    }
    if (req.body?.seniorityRank !== undefined && Number.isFinite(Number(req.body.seniorityRank))) {
        coordinator.seniorityRank = Number(req.body.seniorityRank);
    }
    if (['Available', 'Busy', 'Off duty'].includes(req.body?.dutyStatus)) {
        coordinator.dutyStatus = req.body.dutyStatus;
    }
    if (typeof req.body?.isActive === 'boolean') {
        coordinator.isActive = req.body.isActive;
    }
    await coordinator.save();
    res.json({ coordinator: serializeUser(coordinator) });
}

export async function deleteCoordinator(req, res) {
    const id = String(req.params.id || '');
    if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid coordinator ID.' });
        return;
    }
    const coordinator = await User.findOneAndDelete({ _id: id, role: 'coordinator' });
    if (!coordinator) {
        res.status(404).json({ error: 'Coordinator not found.' });
        return;
    }
    await Ticket.updateMany({ acceptedBy: coordinator._id, status: { $in: ['Accepted', 'In Progress'] } }, { $set: { status: 'Pending', acceptedBy: null, acceptedAt: null } });
    await recordAuditLog({
        actor: req.user,
        action: 'user_deleted',
        details: `Deleted coordinator ${coordinator.name} (${coordinator.userId}).`,
    });
    res.json({ deleted: true });
}

export async function getAdminUrgentAlerts(_req, res) {
    const [alerts, logs] = await Promise.all([
        UrgentAlert.find()
            .populate('student', 'name userId phone email honourScore')
            .populate('acceptedBy', 'name userId phone category seniority dutyStatus')
            .populate('ticket', 'ticketId status category isEmergencyPinned')
            .sort({ startedAt: -1 }),
        UrgentLog.find()
            .populate('acceptedBy', 'name userId')
            .sort({ timestamp: -1 })
            .limit(40),
    ]);
    res.json({ alerts, logs });
}

export async function adminAssignUrgentAlert(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const id = String(req.params.id || '');
    const coordinatorId = typeof req.body?.coordinatorId === 'string' && req.body.coordinatorId.trim()
        ? req.body.coordinatorId.trim()
        : req.user._id.toString();
    if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(coordinatorId)) {
        res.status(400).json({ error: 'Invalid alert or coordinator ID.' });
        return;
    }
    const assignee = await User.findById(coordinatorId);
    if (!assignee || !assignee.isActive) {
        res.status(404).json({ error: 'Assignee not found.' });
        return;
    }
    const now = new Date();
    const alert = await UrgentAlert.findByIdAndUpdate(id, {
        $set: {
            status: 'Accepted',
            acceptedBy: assignee._id,
            acceptedAt: now,
            ringingCoordinators: [],
        },
    }, { new: true });
    if (!alert) {
        res.status(404).json({ error: 'Urgent alert not found.' });
        return;
    }
    if (alert.ticket) {
        await Ticket.updateOne({ _id: alert.ticket }, {
            $set: {
                status: 'Accepted',
                acceptedBy: assignee._id,
                acceptedAt: now,
                firstResponseAt: now,
                lastActivityAt: now,
                isEmergencyPinned: false,
                ...(assignee.category ? { category: assignee.category } : {}),
            },
        });
    }
    await Notification.create({
        user: alert.student,
        alertId: alert._id.toString(),
        message: `Help is assigned: ${assignee.name} (${assignee.phone || 'Campus Desk'}) is taking your urgent alert.`,
        type: 'urgent',
    });
    if (assignee._id.toString() !== req.user._id.toString()) {
        await Notification.create({
            user: assignee._id,
            alertId: alert._id.toString(),
            message: `Admin assigned an urgent alert to you. Please contact the student right away.`,
            type: 'urgent',
        });
    }
    await recordAuditLog({
        actor: req.user,
        action: 'ticket_reassigned',
        ticket: alert.ticket || null,
        details: `Assigned urgent alert to ${assignee.name} (${assignee.userId}).`,
    });
    res.json({ alert });
}

export async function updateHelpline(req, res) {
    const id = String(req.params.id || '');
    if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid helpline ID.' });
        return;
    }
    const helpline = await Helpline.findById(id);
    if (!helpline) {
        res.status(404).json({ error: 'Helpline not found.' });
        return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
        helpline.name = req.body.name.trim();
    }
    if (typeof req.body?.number === 'string' && req.body.number.trim()) {
        helpline.number = req.body.number.trim();
    }
    if (typeof req.body?.description === 'string' && req.body.description.trim()) {
        helpline.description = req.body.description.trim();
    }
    await helpline.save();
    await recordAuditLog({
        actor: req.user,
        action: 'settings_updated',
        details: `Updated helpline "${helpline.name}" (${helpline.number}).`,
    });
    res.json({ helpline });
}

export async function getAdminSettings(_req, res) {
    const [settings, helplines] = await Promise.all([
        getSystemSettings(),
        Helpline.find().sort({ order: 1, name: 1 }),
    ]);
    res.json({ settings, helplines, demoMode: env.DEMO_MODE });
}

export async function updateAdminSettings(req, res) {
    const settings = await getSystemSettings();
    const numericFields = [
        ['waveSize', 1, 20],
        ['waveSeconds', 5, 300],
        ['timeoutSeconds', 15, 1800],
        ['demoWaveSeconds', 3, 120],
        ['demoTimeoutSeconds', 10, 600],
        ['escalationLevel4Minutes', 1, 120],
        ['escalationLevel3Minutes', 1, 240],
        ['escalationLevel2Minutes', 2, 720],
        ['escalationLevel1Minutes', 5, 1440],
        ['subTaskIdleMinutes', 1, 720],
        ['acceptedIdleMinutes', 1, 1440],
        ['stage2Multiplier', 1.5, 5],
    ];
    for (const [key, minVal, maxVal] of numericFields) {
        if (req.body?.[key] !== undefined && Number.isFinite(Number(req.body[key]))) {
            settings[key] = Math.min(maxVal, Math.max(minVal, Number(req.body[key])));
        }
    }
    await settings.save();
    await recordAuditLog({
        actor: req.user,
        action: 'settings_updated',
        details: `Updated urgent wave (size ${settings.waveSize}, ${settings.waveSeconds}s/${settings.timeoutSeconds}s) & escalation thresholds.`,
    });
    res.json({ settings });
}

export async function getAdminAuditLogs(req, res) {
    const action = typeof req.query?.action === 'string' ? req.query.action.trim() : '';
    const role = typeof req.query?.role === 'string' ? req.query.role.trim() : '';
    const q = typeof req.query?.q === 'string' ? req.query.q.trim() : '';

    const filter = {};
    if (action)
        filter.action = action;
    if (role)
        filter.actorRole = role;
    if (q) {
        const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, 'i');
        filter.$or = [
            { ticketCode: regex },
            { actorName: regex },
            { actorUserId: regex },
            { details: regex },
        ];
    }
    const logs = await AuditLog.find(filter).sort({ timestamp: -1 }).limit(200);
    res.json({ logs });
}

export async function getAdminImpact(_req, res) {
    const [tickets, subTasks, coordinators, urgentAlerts, urgentLogs, honourEvents, honourRequests] = await Promise.all([
        Ticket.find().select('category status acceptedBy createdAt acceptedAt firstResponseAt resolvedAt urgencyStatus transferCount escalated escalatedStage2 feedbackRating studentRating'),
        SubTask.find().select('category status escalated'),
        User.find({ role: 'coordinator' }).select('name userId category dutyStatus'),
        UrgentAlert.find().select('status currentWave startedAt acceptedAt'),
        UrgentLog.find().select('wave outcome responseTimeSeconds'),
        HonourEvent.find().select('kind change'),
        HonourRequest.find().select('status points'),
    ]);

    // 1. Response & Resolution Times
    const responseMinutes = [];
    const resolutionHours = [];
    const ratings = [];
    let urgencyRaised = 0;
    let urgencyLowered = 0;
    let urgencyConfirmed = 0;
    let totalTransfers = 0;
    let ticketEscalations = 0;

    for (const t of tickets) {
        const firstRes = t.firstResponseAt || t.acceptedAt;
        if (firstRes) {
            responseMinutes.push(Math.max(1, (new Date(firstRes).getTime() - new Date(t.createdAt).getTime()) / 60_000));
        }
        if (t.resolvedAt) {
            resolutionHours.push(Math.max(0.1, (new Date(t.resolvedAt).getTime() - new Date(t.createdAt).getTime()) / 3_600_000));
        }
        const r = t.feedbackRating ?? t.studentRating;
        if (typeof r === 'number' && r >= 1)
            ratings.push(r);
        if (t.urgencyStatus === 'Raised')
            urgencyRaised += 1;
        else if (t.urgencyStatus === 'Lowered')
            urgencyLowered += 1;
        else if (t.urgencyStatus === 'Confirmed')
            urgencyConfirmed += 1;
        totalTransfers += t.transferCount || 0;
        if (t.escalated)
            ticketEscalations += 1;
    }

    const avgFirstResponseMinutes = responseMinutes.length > 0
        ? Math.round(responseMinutes.reduce((s, v) => s + v, 0) / responseMinutes.length)
        : 0;
    const avgResolutionHours = resolutionHours.length > 0
        ? Math.round((resolutionHours.reduce((s, v) => s + v, 0) / resolutionHours.length) * 10) / 10
        : 0;
    const avgSatisfaction = ratings.length > 0
        ? Math.round((ratings.reduce((s, v) => s + v, 0) / ratings.length) * 100) / 100
        : 0;

    // 2. Tickets per category and per coordinator
    const perCategory = WELLBEING_CATEGORIES.map((category) => ({
        name: category,
        count: tickets.filter((t) => t.category === category).length,
    }));

    const coordCountMap = new Map();
    for (const t of tickets) {
        if (t.acceptedBy) {
            const k = t.acceptedBy.toString();
            coordCountMap.set(k, (coordCountMap.get(k) || 0) + 1);
        }
    }
    const perCoordinator = coordinators.map((c) => ({
        name: c.name,
        userId: c.userId,
        category: c.category,
        count: coordCountMap.get(c._id.toString()) || 0,
    }));

    // 3. Urgent alert wave acceptance percentages + avg time to accept
    const completedAlerts = urgentAlerts.filter((a) => a.status === 'Accepted' || a.status === 'TimedOut');
    const waveCounts = { wave1: 0, wave2: 0, wave3: 0, wave4: 0, timedOut: 0 };
    const urgentAcceptSeconds = [];
    for (const a of completedAlerts) {
        if (a.status === 'TimedOut') {
            waveCounts.timedOut += 1;
        }
        else {
            if (a.currentWave === 1)
                waveCounts.wave1 += 1;
            else if (a.currentWave === 2)
                waveCounts.wave2 += 1;
            else if (a.currentWave === 3)
                waveCounts.wave3 += 1;
            else
                waveCounts.wave4 += 1;
            if (a.acceptedAt) {
                urgentAcceptSeconds.push(Math.max(1, Math.round((new Date(a.acceptedAt).getTime() - new Date(a.startedAt).getTime()) / 1000)));
            }
        }
    }
    // Include UrgentLog historical samples if UrgentAlerts are fewer
    const acceptedLogs = urgentLogs.filter((l) => l.outcome === 'accepted');
    if (completedAlerts.length === 0 && acceptedLogs.length > 0) {
        for (const l of urgentLogs) {
            if (l.outcome === 'timed_out')
                waveCounts.timedOut += 1;
            else if (l.outcome === 'accepted') {
                if (l.wave === 1)
                    waveCounts.wave1 += 1;
                else if (l.wave === 2)
                    waveCounts.wave2 += 1;
                else if (l.wave === 3)
                    waveCounts.wave3 += 1;
                else
                    waveCounts.wave4 += 1;
                if (l.responseTimeSeconds)
                    urgentAcceptSeconds.push(l.responseTimeSeconds);
            }
        }
    }

    const totalUrgentOutcomes = waveCounts.wave1 + waveCounts.wave2 + waveCounts.wave3 + waveCounts.wave4 + waveCounts.timedOut;
    const pct = (n) => (totalUrgentOutcomes > 0 ? Math.round((n / totalUrgentOutcomes) * 100) : 0);
    const urgentWaveBreakdown = [
        { label: 'Wave 1', count: waveCounts.wave1, percent: pct(waveCounts.wave1) },
        { label: 'Wave 2', count: waveCounts.wave2, percent: pct(waveCounts.wave2) },
        { label: 'Wave 3', count: waveCounts.wave3, percent: pct(waveCounts.wave3) },
        { label: 'Wave 4 (All)', count: waveCounts.wave4, percent: pct(waveCounts.wave4) },
        { label: 'Timed Out', count: waveCounts.timedOut, percent: pct(waveCounts.timedOut) },
    ];
    const avgUrgentAcceptSeconds = urgentAcceptSeconds.length > 0
        ? Math.round(urgentAcceptSeconds.reduce((s, v) => s + v, 0) / urgentAcceptSeconds.length)
        : 0;

    // 4. SubTasks & Escalations & Warnings vs Penalties
    const subTaskEscalations = subTasks.filter((s) => s.escalated).length;
    const warningsIssued = honourEvents.filter((e) => e.kind === 'warning').length;
    const penaltiesApproved = honourRequests.filter((r) => r.status === 'Approved').length;

    res.json({
        label: 'Prototype results',
        avgFirstResponseMinutes,
        avgResolutionHours,
        totalTickets: tickets.length,
        perCategory,
        perCoordinator,
        urgentWaveBreakdown,
        totalUrgentOutcomes,
        avgUrgentAcceptSeconds,
        urgencyCorrections: {
            raised: urgencyRaised,
            lowered: urgencyLowered,
            confirmed: urgencyConfirmed,
            totalCorrected: urgencyRaised + urgencyLowered,
        },
        transfersCount: totalTransfers,
        subTasksCount: subTasks.length,
        escalationsCount: ticketEscalations + subTaskEscalations,
        ticketEscalations,
        subTaskEscalations,
        avgSatisfaction,
        ratedCount: ratings.length,
        warningsIssued,
        penaltiesApproved,
    });
}

export async function getNotifications(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const notifications = await Notification.find({ user: req.user._id })
        .sort({ createdAt: -1 })
        .limit(35);
    const unreadCount = notifications.filter((n) => !n.read).length;
    res.json({ notifications, unreadCount });
}

export async function markNotificationRead(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const id = String(req.params.id || '');
    if (id === 'all') {
        await Notification.updateMany({ user: req.user._id, read: false }, { $set: { read: true } });
        res.json({ ok: true });
        return;
    }
    if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid notification ID.' });
        return;
    }
    await Notification.updateOne({ _id: id, user: req.user._id }, { $set: { read: true } });
    res.json({ ok: true });
}

export async function getAdminNotificationManagerData(_req, res) {
    const [recipients, sentNotifications] = await Promise.all([
        User.find({ role: { $in: ['student', 'coordinator'] }, isActive: true })
            .select('userId name role category email')
            .sort({ role: 1, name: 1 }),
        Notification.find({ sentByAdmin: true })
            .populate('user', 'userId name role category')
            .sort({ createdAt: -1 })
            .limit(80),
    ]);
    res.json({
        recipients: recipients.map((r) => ({
            id: r._id.toString(),
            userId: r.userId,
            name: r.name,
            role: r.role,
            category: r.category,
            email: r.email,
        })),
        sentNotifications,
    });
}

export async function postAdminNotification(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const targetType = String(req.body?.targetType || 'person');
    const targetUserId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const messageTemplate = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const ticketId = typeof req.body?.ticketId === 'string' ? req.body.ticketId.trim().toUpperCase() : '';
    const allowedTypes = ['info', 'warning', 'urgent', 'honour'];
    const type = allowedTypes.includes(req.body?.type) ? req.body.type : 'info';
    if (!messageTemplate || messageTemplate.length < 3) {
        res.status(400).json({ error: 'Please enter a notification message (at least 3 characters).' });
        return;
    }
    let targetUsers = [];
    let audienceLabel = '';
    if (targetType === 'everyone' || (targetType === 'person' && targetUserId.toLowerCase() === 'all')) {
        targetUsers = await User.find({
            role: { $in: ['student', 'coordinator'] },
            isActive: true,
        }).select('_id name userId');
        audienceLabel = 'All Students & Coordinators';
    }
    else if (targetType === 'person') {
        if (!targetUserId || !Types.ObjectId.isValid(targetUserId)) {
            res.status(400).json({ error: 'Please select a student or coordinator.' });
            return;
        }
        const person = await User.findOne({
            _id: targetUserId,
            role: { $in: ['student', 'coordinator'] },
            isActive: true,
        }).select('_id name userId');
        if (!person) {
            res.status(404).json({ error: 'Selected recipient was not found or is inactive.' });
            return;
        }
        targetUsers = [person];
        audienceLabel = `${person.name} (${person.userId})`;
    }
    else if (targetType === 'all_students') {
        targetUsers = await User.find({ role: 'student', isActive: true }).select('_id name userId');
        audienceLabel = 'All Active Students';
    }
    else if (targetType === 'all_coordinators') {
        targetUsers = await User.find({ role: 'coordinator', isActive: true }).select('_id name userId');
        audienceLabel = 'All Active Coordinators';
    }
    else if (targetType === 'category_coordinators') {
        if (!WELLBEING_CATEGORIES.includes(category)) {
            res.status(400).json({ error: 'Please pick a valid well-being category.' });
            return;
        }
        targetUsers = await User.find({
            role: 'coordinator',
            category,
            isActive: true,
        }).select('_id name userId');
        audienceLabel = `${category} Coordinators`;
    }
    else {
        res.status(400).json({ error: 'Invalid target audience.' });
        return;
    }
    if (targetUsers.length === 0) {
        res.status(400).json({ error: 'No active recipients matched the selected target.' });
        return;
    }
    const docs = targetUsers.map((recipient) => {
        const firstName = recipient.name.split(/\s+/)[0] || recipient.name;
        const personalizedMsg = messageTemplate
            .replace(/\{name\}/gi, recipient.name)
            .replace(/\{firstName\}/gi, firstName)
            .replace(/\{id\}/gi, recipient.userId);
        const personalizedTitle = title
            .replace(/\{name\}/gi, recipient.name)
            .replace(/\{firstName\}/gi, firstName);
        return {
            user: recipient._id,
            sender: req.user._id,
            sentByAdmin: true,
            audienceLabel,
            title: personalizedTitle,
            ticketId,
            message: personalizedMsg,
            type,
            read: false,
        };
    });
    const created = await Notification.insertMany(docs);
    res.status(201).json({
        createdCount: created.length,
        audienceLabel,
    });
}

export async function deleteAdminNotification(req, res) {
    const id = String(req.params.id || '');
    if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid notification ID.' });
        return;
    }
    await Notification.deleteOne({ _id: id, sentByAdmin: true });
    res.json({ deleted: true });
}
