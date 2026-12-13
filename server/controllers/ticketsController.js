import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import {
    Appeal,
    ChatMessage,
    HonourEvent,
    HonourRequest,
    Interaction,
    Lab,
    Notification,
    Resource,
    SubTask,
    Ticket,
    UrgentAlert,
    User,
    WELLBEING_CATEGORIES,
} from '../models/index.js';
import { env } from '../config/env.js';
import { evaluateTicketUrgency, recomputePriorityWithLevel, urgencyLevelLabel, evaluateWellBeingCheckIn } from '../rules/urgencyRules.js';
import { compareTicketsForQueue } from '../rules/priorityRules.js';
import { evaluatePenaltyProtection, getHonourTier, MAX_HONOUR_PENALTY_POINTS } from '../rules/honourRules.js';
import { generateTemporaryPassword } from '../rules/passwordRules.js';
import { sendCredentialEmail } from '../services/emailService.js';
import { getAllHelplines, startUrgentAlert } from '../services/urgentNotifier.js';
import { recordAuditLog } from '../services/auditService.js';
import { serializeUser } from './authController.js';

async function generateTicketId() {
    const count = await Ticket.countDocuments();
    let n = 1001 + count;
    while (await Ticket.exists({ ticketId: `TKT-${n}` })) {
        n += 1;
    }
    return `TKT-${n}`;
}

async function generateStudentId() {
    const count = await User.countDocuments({ role: 'student' });
    let n = 1001 + count;
    while (await User.exists({ userId: `STU-${n}` })) {
        n += 1;
    }
    return `STU-${n}`;
}

function findTicketQuery(idOrCode) {
    if (Types.ObjectId.isValid(idOrCode)) {
        return { _id: new Types.ObjectId(idOrCode) };
    }
    return { ticketId: String(idOrCode || '').toUpperCase() };
}

function maskStudentForCoordinator(studentObj, identityVisibility) {
    if (!studentObj || typeof studentObj !== 'object')
        return studentObj;
    const plain = typeof studentObj.toObject === 'function' ? studentObj.toObject() : { ...studentObj };
    if (identityVisibility === 'id_only') {
        return {
            _id: plain._id,
            userId: plain.userId,
            name: `Student ID ${plain.userId}`,
            email: 'Hidden by student privacy preference',
            phone: 'Hidden',
            honourScore: plain.honourScore,
            avatarUrl: '',
            identityMasked: true,
        };
    }
    return plain;
}

function serializeTicketForCoordinator(ticketDoc) {
    const plain = typeof ticketDoc.toObject === 'function' ? ticketDoc.toObject() : { ...ticketDoc };
    plain.student = maskStudentForCoordinator(plain.student, plain.identityVisibility);
    const prot = evaluatePenaltyProtection({ ticket: plain });
    plain.isPenaltyBlocked = prot.blocked;
    plain.penaltyBlockReason = prot.reason;
    return plain;
}

// ======================================================
// RESOURCES (While-You-Wait Guides)
// ======================================================
export async function getResources(req, res) {
    const category = typeof req.query?.category === 'string' ? req.query.category.trim() : '';
    const filter = category ? { categoryKeys: { $in: [category, 'All'] } } : {};
    const resources = await Resource.find(filter).sort({ type: 1, title: 1 });
    res.json({ resources });
}

// ======================================================
// STUDENT ENDPOINTS
// ======================================================
export async function getStudentOverview(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const tickets = await Ticket.find({ student: req.user._id }).sort({ createdAt: -1 });
    const total = tickets.length;
    const pending = tickets.filter((t) => t.status === 'Pending').length;
    const inProgress = tickets.filter((t) => t.status === 'Accepted' || t.status === 'In Progress').length;
    const resolved = tickets.filter((t) => t.status === 'Resolved').length;
    const blocked = tickets.filter((t) => t.status === 'Blocked').length;

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    const byMonth = Array.from({ length: 6 }, (_, idx) => {
        const d = new Date(now.getFullYear(), now.getMonth() - (5 - idx), 1);
        const label = monthNames[d.getMonth()];
        const monthTickets = tickets.filter((t) => {
            const created = new Date(t.createdAt);
            return created.getFullYear() === d.getFullYear() && created.getMonth() === d.getMonth();
        });
        return {
            month: label,
            tickets: monthTickets.length,
            resolved: monthTickets.filter((t) => t.status === 'Resolved').length,
        };
    });

    const byCategory = WELLBEING_CATEGORIES.map((cat) => {
        const catList = tickets.filter((t) => t.category === cat);
        return {
            category: cat,
            total: catList.length,
            pending: catList.filter((t) => t.status === 'Pending').length,
            inProgress: catList.filter((t) => t.status === 'Accepted' || t.status === 'In Progress').length,
            resolved: catList.filter((t) => t.status === 'Resolved').length,
        };
    });

    const byStatus = [
        { name: 'Pending', value: pending },
        { name: 'In Progress', value: inProgress },
        { name: 'Resolved', value: resolved },
        { name: 'Blocked', value: blocked },
    ];

    res.json({
        stats: { total, pending, inProgress, resolved, blocked },
        byMonth,
        byCategory,
        byStatus,
        recentTickets: tickets.slice(0, 4),
    });
}

export async function createTicket(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    if (!WELLBEING_CATEGORIES.includes(category)) {
        res.status(400).json({ error: 'Please select a valid well-being category.' });
        return;
    }
    const formAnswers = req.body?.formAnswers && typeof req.body.formAnswers === 'object' ? req.body.formAnswers : {};
    const urgencyAnswers = req.body?.urgencyAnswers && typeof req.body.urgencyAnswers === 'object' ? req.body.urgencyAnswers : {};
    const rawDesc = typeof req.body?.description === 'string'
        ? req.body.description.trim()
        : typeof formAnswers.description === 'string'
            ? String(formAnswers.description).trim()
            : '';
    if (!rawDesc || rawDesc.length < 5) {
        res.status(400).json({ error: 'Please include a brief description of what you need help with.' });
        return;
    }

    const allowedConsent = ['full', 'needed_only', 'ask_first'];
    const shareConsent = allowedConsent.includes(req.body?.shareConsent) ? req.body.shareConsent : 'needed_only';
    const identityVisibility = req.body?.identityVisibility === 'id_only' ? 'id_only' : 'name';

    const evalResult = evaluateTicketUrgency({
        category,
        description: rawDesc,
        formAnswers,
        urgencyAnswers,
        honourScore: req.user.honourScore ?? 100,
    });

    const ticketId = await generateTicketId();
    const now = new Date();
    const ticket = await Ticket.create({
        ticketId,
        student: req.user._id,
        category,
        formAnswers,
        urgencyAnswers,
        description: rawDesc,
        claimedUrgencyLevel: evalResult.claimedUrgencyLevel,
        verifiedUrgencyLevel: null,
        urgencyReason: '',
        urgencyStatus: 'Unreviewed',
        urgencyLevel: evalResult.urgencyLevel,
        priorityScore: evalResult.priorityScore,
        priorityLabel: evalResult.priorityLabel,
        rankReason: evalResult.rankReason,
        hasDangerFlag: evalResult.hasDangerFlag,
        isEmergencyPinned: false,
        status: 'Pending',
        isUrgentReminder: evalResult.hasDangerFlag,
        shareConsent,
        identityVisibility,
        lastActivityAt: now,
    });

    const categoryCoords = await User.find({
        role: 'coordinator',
        category,
        isActive: true,
    }).select('_id');
    if (categoryCoords.length > 0) {
        await Notification.insertMany(categoryCoords.map((c) => ({
            user: c._id,
            ticketId: ticket.ticketId,
            message: `New ${category} ticket ${ticket.ticketId} (${evalResult.priorityLabel}).`,
            type: evalResult.hasDangerFlag ? 'urgent' : 'info',
        })));
    }

    let urgentAlert = null;
    let helplines = null;
    if (evalResult.hasDangerFlag) {
        const started = await startUrgentAlert({
            student: req.user,
            description: rawDesc,
            phone: req.user.phone || '',
            existingTicketId: ticket._id,
            hasDangerFlag: true,
        });
        urgentAlert = started.alert;
        helplines = await getAllHelplines();
    }

    const resources = await Resource.find({ categoryKeys: { $in: [category, 'All'] } }).limit(4);

    res.status(201).json({
        ticket,
        urgentAlert,
        helplines,
        resources,
        crisisTriggered: evalResult.hasDangerFlag,
    });
}

export async function getMyTickets(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const tickets = await Ticket.find({ student: req.user._id })
        .populate('acceptedBy', 'name userId category phone email seniority avatarUrl')
        .populate('urgencyReviewedBy', 'name userId')
        .sort({ createdAt: -1 });
    res.json({ tickets });
}

export async function getTicketDetail(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    // Privacy safeguard: Admin cannot read private ticket answers or chats
    if (req.user.role === 'admin') {
        res.status(403).json({ error: 'Privacy policy: Admins view ticket metadata and statistics only, not private ticket answers or chats.' });
        return;
    }
    const idOrCode = String(req.params.id || '');
    const ticket = await Ticket.findOne(findTicketQuery(idOrCode))
        .populate('student', 'name userId email phone honourScore avatarUrl')
        .populate('acceptedBy', 'name userId category phone email seniority avatarUrl')
        .populate('urgencyReviewedBy', 'name userId');
    if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
    }
    const studentId = typeof ticket.student === 'object' && ticket.student && '_id' in ticket.student
        ? ticket.student._id.toString()
        : String(ticket.student);

    if (req.user.role === 'student' && studentId !== req.user._id.toString()) {
        res.status(403).json({ error: 'You can only view your own tickets.' });
        return;
    }
    if (req.user.role === 'coordinator') {
        const hasSubTaskInCategory = await SubTask.exists({
            ticket: ticket._id,
            category: req.user.category,
            consentApproved: true,
        });
        if (ticket.category !== req.user.category &&
            !ticket.isEmergencyPinned &&
            ticket.acceptedBy?._id?.toString() !== req.user._id.toString() &&
            !hasSubTaskInCategory) {
            res.status(403).json({ error: 'Coordinators can only access tickets in their assigned category or linked support requests.' });
            return;
        }
    }

    const [interactions, messages, appeal, subTasks, resources, linkedAlert] = await Promise.all([
        Interaction.find({ ticket: ticket._id })
            .populate('coordinator', 'name phone category userId')
            .sort({ createdAt: 1 }),
        ChatMessage.find({ ticket: ticket._id }).sort({ createdAt: 1 }),
        Appeal.findOne({ ticket: ticket._id, student: studentId }).sort({ createdAt: -1 }),
        SubTask.find({ ticket: ticket._id })
            .populate('requestedBy', 'name userId category')
            .populate('acceptedBy', 'name userId category')
            .populate('waitsFor', 'category status note')
            .sort({ createdAt: 1 }),
        Resource.find({ categoryKeys: { $in: [ticket.category, 'All'] } }).limit(4),
        UrgentAlert.findOne({ ticket: ticket._id }).select('hasDangerFlag status falseAlertMarked'),
    ]);

    let queuePosition = null;
    if (ticket.status === 'Pending') {
        const categoryPending = await Ticket.find({
            status: 'Pending',
            $or: [{ category: ticket.category }, { isEmergencyPinned: true }],
        }).select('_id isEmergencyPinned urgencyLevel priorityScore createdAt');
        categoryPending.sort(compareTicketsForQueue);
        const idx = categoryPending.findIndex((t) => t._id.toString() === ticket._id.toString());
        queuePosition = idx >= 0 ? idx + 1 : null;
    }

    // Mental & Emotional > 3 days check-in eligibility
    let checkInNeeded = false;
    if (req.user.role === 'student' &&
        ticket.category === 'Mental and Emotional' &&
        ['Pending', 'Accepted', 'In Progress'].includes(ticket.status)) {
        const latestCheckIn = ticket.checkInRatings?.length
            ? ticket.checkInRatings[ticket.checkInRatings.length - 1].createdAt
            : ticket.createdAt;
        const ageDays = (Date.now() - new Date(latestCheckIn).getTime()) / 86_400_000;
        if (ageDays >= 3) {
            checkInNeeded = true;
        }
    }

    const protection = evaluatePenaltyProtection({ ticket, alert: linkedAlert });

    if (req.user.role === 'coordinator') {
        await recordAuditLog({
            actor: req.user,
            action: 'viewed',
            ticket: ticket._id,
            ticketCode: ticket.ticketId,
            details: `Coordinator viewed ${ticket.ticketId} (${ticket.category}).`,
        });
    }

    const ticketObj = req.user.role === 'coordinator'
        ? serializeTicketForCoordinator(ticket)
        : { ...ticket.toObject(), isPenaltyBlocked: protection.blocked, penaltyBlockReason: protection.reason };

    res.json({
        ticket: ticketObj,
        interactions,
        messages,
        queuePosition,
        appeal,
        subTasks,
        resources,
        checkInNeeded,
        penaltyProtection: protection,
    });
}

export async function getTicketFeedback(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    if (req.user.role === 'admin') {
        res.status(403).json({ error: 'Privacy policy: Admins cannot read private ticket chats or answers.' });
        return;
    }
    const idOrCode = String(req.params.id || '');
    const ticket = await Ticket.findOne(findTicketQuery(idOrCode)).populate('acceptedBy', 'name phone category userId');
    if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
    }
    if (req.user.role === 'student' && ticket.student.toString() !== req.user._id.toString()) {
        res.status(403).json({ error: 'Forbidden.' });
        return;
    }
    const [interactions, messages, subTasks] = await Promise.all([
        Interaction.find({ ticket: ticket._id })
            .populate('coordinator', 'name phone category')
            .sort({ createdAt: 1 }),
        ChatMessage.find({ ticket: ticket._id }).sort({ createdAt: 1 }),
        SubTask.find({ ticket: ticket._id })
            .populate('acceptedBy', 'name userId category')
            .sort({ createdAt: 1 }),
    ]);
    res.json({ ticket, interactions, messages, subTasks });
}

export async function getTicketMessages(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    if (req.user.role === 'admin') {
        res.status(403).json({ error: 'Privacy policy: Admins cannot view private student-coordinator chat messages.' });
        return;
    }
    const ticket = await Ticket.findOne(findTicketQuery(String(req.params.id || '')));
    if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
    }
    if (req.user.role === 'student' && ticket.student.toString() !== req.user._id.toString()) {
        res.status(403).json({ error: 'Forbidden.' });
        return;
    }
    if (req.user.role === 'coordinator' &&
        ticket.acceptedBy?.toString() !== req.user._id.toString() &&
        ticket.category !== req.user.category) {
        res.status(403).json({ error: 'Forbidden.' });
        return;
    }
    const messages = await ChatMessage.find({ ticket: ticket._id }).sort({ createdAt: 1 });
    res.json({ messages });
}

export async function postTicketMessage(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    if (req.user.role === 'admin') {
        res.status(403).json({ error: 'Privacy policy: Admins do not participate in private ticket chats.' });
        return;
    }
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) {
        res.status(400).json({ error: 'Message text cannot be empty.' });
        return;
    }
    const ticket = await Ticket.findOne(findTicketQuery(String(req.params.id || '')));
    if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
    }
    if (req.user.role === 'student' && ticket.student.toString() !== req.user._id.toString()) {
        res.status(403).json({ error: 'Forbidden.' });
        return;
    }
    if (req.user.role === 'coordinator' &&
        ticket.acceptedBy?.toString() !== req.user._id.toString()) {
        res.status(403).json({ error: 'Only the assigned coordinator can message on this case.' });
        return;
    }
    const now = new Date();
    const sender = req.user.role === 'student' ? 'student' : 'coordinator';
    const msg = await ChatMessage.create({
        ticket: ticket._id,
        sender,
        senderUser: req.user._id,
        text,
    });
    ticket.lastActivityAt = now;
    if (sender === 'coordinator') {
        if (!ticket.firstResponseAt) {
            ticket.firstResponseAt = now;
        }
        const hasChatInteraction = await Interaction.exists({ ticket: ticket._id, type: 'chat' });
        if (!hasChatInteraction) {
            await Interaction.create({
                ticket: ticket._id,
                coordinator: req.user._id,
                type: 'chat',
                payload: { started: true },
            });
        }
        if (ticket.status === 'Accepted') {
            ticket.status = 'In Progress';
        }
        await ticket.save();
        await User.updateOne({ _id: req.user._id }, { $set: { lastActiveAt: now } });
        await Notification.create({
            user: ticket.student,
            ticketId: ticket.ticketId,
            message: `${req.user.name} sent a chat message on ${ticket.ticketId}.`,
            type: 'chat',
        });
    }
    else {
        await ticket.save();
        if (ticket.acceptedBy) {
            await Notification.create({
                user: ticket.acceptedBy,
                ticketId: ticket.ticketId,
                message: `Student replied in chat on ${ticket.ticketId}.`,
                type: 'chat',
            });
        }
    }
    res.status(201).json({ message: msg });
}

export async function reportTicketConversation(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'Student requested Admin safety review of this conversation.';
    const ticket = await Ticket.findOne(findTicketQuery(String(req.params.id || '')));
    if (!ticket || ticket.student.toString() !== req.user._id.toString()) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
    }
    const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
    if (admins.length > 0) {
        await Notification.insertMany(admins.map((a) => ({
            user: a._id,
            ticketId: ticket.ticketId,
            title: 'Conversation Safety Report',
            message: `Student ${req.user.userId} reported the conversation on ${ticket.ticketId} (${ticket.category}). Note: ${reason}`,
            type: 'warning',
        })));
    }
    await recordAuditLog({
        actor: req.user,
        action: 'conversation_reported',
        ticket: ticket._id,
        ticketCode: ticket.ticketId,
        details: `Student reported chat conversation: ${reason}`,
    });
    res.json({ reported: true, message: 'Admin has been notified for safety review.' });
}

export async function respondSubTaskConsent(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const ticket = await Ticket.findOne(findTicketQuery(String(req.params.id || '')));
    const subTaskId = String(req.params.subTaskId || '');
    if (!ticket || ticket.student.toString() !== req.user._id.toString()) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
    }
    if (!Types.ObjectId.isValid(subTaskId)) {
        res.status(400).json({ error: 'Invalid support request ID.' });
        return;
    }
    const subTask = await SubTask.findOne({ _id: subTaskId, ticket: ticket._id });
    if (!subTask) {
        res.status(404).json({ error: 'Support request not found.' });
        return;
    }
    const approve = req.body?.decision === 'approve';
    const now = new Date();
    if (approve) {
        subTask.consentApproved = true;
        subTask.consentDeclined = false;
        subTask.lastActivityAt = now;
        await subTask.save();
        const targetCoords = await User.find({ role: 'coordinator', category: subTask.category, isActive: true }).select('_id');
        if (targetCoords.length > 0) {
            await Notification.insertMany(targetCoords.map((c) => ({
                user: c._id,
                ticketId: ticket.ticketId,
                message: `New approved support request for ${ticket.ticketId} (${subTask.category}).`,
                type: 'info',
            })));
        }
        await Notification.create({
            user: subTask.requestedBy,
            ticketId: ticket.ticketId,
            message: `Student approved sharing ${ticket.ticketId} with ${subTask.category}.`,
            type: 'info',
        });
    }
    else {
        subTask.consentApproved = false;
        subTask.consentDeclined = true;
        subTask.status = 'Declined';
        subTask.completedAt = now;
        subTask.response = 'Student declined sharing with another category.';
        await subTask.save();
        await Notification.create({
            user: subTask.requestedBy,
            ticketId: ticket.ticketId,
            message: `Student declined cross-category support (${subTask.category}) on ${ticket.ticketId}.`,
            type: 'warning',
        });
    }
    res.json({ subTask });
}

export async function submitWellBeingCheckIn(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const rating = Number(req.body?.rating || 0);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    if (![1, 2, 3, 4, 5].includes(rating)) {
        res.status(400).json({ error: 'Please select a rating from 1 to 5.' });
        return;
    }
    const ticket = await Ticket.findOne(findTicketQuery(String(req.params.id || '')));
    if (!ticket || ticket.student.toString() !== req.user._id.toString()) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
    }
    const previousRating = ticket.checkInRatings?.length
        ? ticket.checkInRatings[ticket.checkInRatings.length - 1].rating
        : null;

    const evalRes = evaluateWellBeingCheckIn({
        currentLevel: ticket.urgencyLevel,
        previousRating,
        rating,
        hasCoordinatorVerified: Boolean(ticket.verifiedUrgencyLevel),
    });

    ticket.checkInRatings.push({ rating, note, createdAt: new Date() });
    ticket.lastActivityAt = new Date();

    if (evalRes.shouldRaiseUrgency) {
        const student = await User.findById(ticket.student).select('honourScore');
        const recomputed = recomputePriorityWithLevel({
            level: evalRes.nextLevel,
            baseBonus: 18,
            honourScore: student?.honourScore ?? 100,
            note: `check-in rated ${rating}/5`,
            escalated: ticket.escalated,
        });
        ticket.urgencyLevel = recomputed.urgencyLevel;
        ticket.priorityScore = recomputed.priorityScore;
        ticket.priorityLabel = recomputed.priorityLabel;
        ticket.rankReason = recomputed.rankReason;
    }
    if (evalRes.startCrisisFlow) {
        ticket.hasDangerFlag = true;
        ticket.isUrgentReminder = true;
    }
    await ticket.save();

    if (ticket.acceptedBy && evalRes.notifyOwner) {
        await Interaction.create({
            ticket: ticket._id,
            coordinator: ticket.acceptedBy,
            type: 'checkin',
            payload: { rating, note, raisedTo: ticket.urgencyLevel },
        });
        await Notification.create({
            user: ticket.acceptedBy,
            ticketId: ticket.ticketId,
            message: `Well-being check-in on ${ticket.ticketId}: student rated ${rating}/5.${evalRes.shouldRaiseUrgency ? ' Urgency was automatically raised.' : ''}`,
            type: evalRes.startCrisisFlow ? 'urgent' : 'warning',
        });
    }

    let urgentAlert = null;
    let helplines = null;
    if (evalRes.startCrisisFlow) {
        const started = await startUrgentAlert({
            student: req.user,
            description: note ? `Check-in crisis alert (rating 1/5): ${note}` : `Check-in crisis alert on ${ticket.ticketId} (rating 1/5)`,
            phone: req.user.phone || '',
            existingTicketId: ticket._id,
            hasDangerFlag: true,
        });
        urgentAlert = started.alert;
        helplines = await getAllHelplines();
    }

    res.json({
        ticket,
        checkInResult: evalRes,
        urgentAlert,
        helplines,
    });
}

export async function rateResolvedTicket(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const rating = Number(req.body?.rating || 0);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    if (rating < 1 || rating > 5) {
        res.status(400).json({ error: 'Rating must be between 1 and 5.' });
        return;
    }
    const ticket = await Ticket.findOne(findTicketQuery(String(req.params.id || '')));
    if (!ticket || ticket.student.toString() !== req.user._id.toString()) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
    }
    ticket.feedbackRating = rating;
    ticket.feedbackNote = note;
    ticket.studentRating = rating;
    ticket.studentRatingNote = note;
    await ticket.save();
    res.json({ ticket });
}

export async function getMyHonour(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const [events, appeals] = await Promise.all([
        HonourEvent.find({ student: req.user._id })
            .populate('ticket', 'ticketId category status')
            .sort({ createdAt: -1 }),
        Appeal.find({ student: req.user._id })
            .populate('ticket', 'ticketId category status')
            .sort({ createdAt: -1 }),
    ]);
    res.json({
        honourScore: req.user.honourScore ?? 100,
        honourTier: getHonourTier(req.user.honourScore ?? 100),
        events,
        appeals,
    });
}

export async function submitStudentAppeal(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const type = req.body?.type === 'blocked_ticket' ? 'blocked_ticket' : 'honour_decrease';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    const ticketIdRaw = typeof req.body?.ticketId === 'string' ? req.body.ticketId.trim() : '';
    const honourEventId = typeof req.body?.honourEventId === 'string' ? req.body.honourEventId.trim() : '';
    if (!reason || reason.length < 5) {
        res.status(400).json({ error: 'Please explain why you are appealing.' });
        return;
    }
    let ticketObjectId = null;
    if (ticketIdRaw) {
        const t = await Ticket.findOne(findTicketQuery(ticketIdRaw));
        if (t && t.student.toString() === req.user._id.toString()) {
            ticketObjectId = t._id;
        }
    }
    let eventObjectId = null;
    if (honourEventId && Types.ObjectId.isValid(honourEventId)) {
        const ev = await HonourEvent.findById(honourEventId);
        if (ev && ev.student.toString() === req.user._id.toString()) {
            eventObjectId = ev._id;
            if (!ticketObjectId && ev.ticket)
                ticketObjectId = ev.ticket;
        }
    }
    const appeal = await Appeal.create({
        student: req.user._id,
        honourEvent: eventObjectId,
        ticket: ticketObjectId,
        type,
        reason,
        status: 'Pending',
    });
    const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
    if (admins.length > 0) {
        await Notification.insertMany(admins.map((a) => ({
            user: a._id,
            message: `${req.user.name} submitted a ${type === 'blocked_ticket' ? 'blocked ticket' : 'honour score'} appeal.`,
            type: 'honour',
        })));
    }
    res.status(201).json({ appeal });
}

// ======================================================
// COORDINATOR ENDPOINTS
// ======================================================
export async function updateCoordinatorDutyStatus(req, res) {
    if (!req.user || req.user.role !== 'coordinator') {
        res.status(403).json({ error: 'Coordinator access required.' });
        return;
    }
    const nextStatus = req.body?.dutyStatus;
    if (!['Available', 'Busy', 'Off duty'].includes(nextStatus)) {
        res.status(400).json({ error: 'Duty status must be Available, Busy, or Off duty.' });
        return;
    }
    const now = new Date();
    const updated = await User.findByIdAndUpdate(req.user._id, {
        $set: { dutyStatus: nextStatus, lastActiveAt: now },
    }, { new: true });
    res.json({ user: serializeUser(updated) });
}

export async function getCoordinatorOverview(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const category = req.user.category;
    const [pendingCount, myCases, myHonourReqs, subTasksWaitingOnMe, escalatedPendingCount] = await Promise.all([
        Ticket.countDocuments({
            status: 'Pending',
            $or: [{ category }, { isEmergencyPinned: true }],
        }),
        Ticket.find({ acceptedBy: req.user._id }),
        HonourRequest.countDocuments({ coordinator: req.user._id }),
        SubTask.countDocuments({
            $or: [
                { category, status: 'Pending', consentApproved: true },
                { acceptedBy: req.user._id, status: 'Accepted' },
            ],
        }),
        Ticket.countDocuments({
            status: 'Pending',
            escalated: true,
            $or: [{ category }, { isEmergencyPinned: true }],
        }),
    ]);

    const myAccepted = myCases.filter((t) => t.status === 'Accepted' || t.status === 'In Progress').length;
    const resolvedByMe = myCases.filter((t) => t.status === 'Resolved').length;
    const blockedByMe = myCases.filter((t) => t.status === 'Blocked').length;

    const responseTimes = myCases
        .filter((t) => t.firstResponseAt || t.acceptedAt)
        .map((t) => Math.max(1, Math.round((new Date(t.firstResponseAt || t.acceptedAt).getTime() - new Date(t.createdAt).getTime()) / 60_000)));
    const avgFirstResponseMinutes = responseTimes.length > 0
        ? Math.round(responseTimes.reduce((s, n) => s + n, 0) / responseTimes.length)
        : 0;

    const now = new Date();
    const byWeek = Array.from({ length: 6 }, (_, idx) => {
        const weekOffset = 5 - idx;
        const end = new Date(now.getTime() - weekOffset * 7 * 86_400_000);
        const start = new Date(end.getTime() - 7 * 86_400_000);
        const handled = myCases.filter((t) => {
            const ref = t.resolvedAt || t.acceptedAt || t.createdAt;
            const dt = new Date(ref).getTime();
            return dt >= start.getTime() && dt <= end.getTime();
        });
        return {
            week: weekOffset === 0 ? 'This wk' : `${weekOffset}w ago`,
            handled: handled.length,
            resolved: handled.filter((t) => t.status === 'Resolved').length,
        };
    });

    res.json({
        category,
        dutyStatus: req.user.dutyStatus || 'Available',
        stats: {
            pendingRequests: pendingCount,
            myAccepted,
            resolvedByMe,
            blockedByMe,
            myHonourRequests: myHonourReqs,
            openCases: myAccepted,
            avgFirstResponseMinutes,
            subTasksWaitingOnMe,
            escalatedPendingCount,
        },
        byWeek,
    });
}

export async function getCategoryRequests(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const [pendingTickets, pendingSubTasks] = await Promise.all([
        Ticket.find({
            status: 'Pending',
            $or: [{ category: req.user.category }, { isEmergencyPinned: true }],
        }).populate('student', 'name userId email phone honourScore avatarUrl'),
        SubTask.find({
            category: req.user.category,
            status: 'Pending',
            consentApproved: true,
        })
            .populate('requestedBy', 'name userId category')
            .populate('waitsFor', 'category status note')
            .populate({
            path: 'ticket',
            select: 'ticketId category description urgencyLevel priorityLabel shareConsent identityVisibility student createdAt',
            populate: { path: 'student', select: 'name userId honourScore' },
        })
            .sort({ isBlocking: -1, escalated: -1, createdAt: 1 }),
    ]);

    pendingTickets.sort(compareTicketsForQueue);

    const formattedSubTasks = pendingSubTasks
        .filter((s) => Boolean(s.ticket))
        .map((s) => {
        const plain = s.toObject();
        const t = plain.ticket;
        const maskedStudent = maskStudentForCoordinator(t.student, t.identityVisibility);
        plain.ticket = {
            _id: t._id,
            ticketId: t.ticketId,
            category: t.category,
            urgencyLevel: t.urgencyLevel,
            priorityLabel: t.priorityLabel,
            shareConsent: t.shareConsent,
            identityVisibility: t.identityVisibility,
            student: maskedStudent,
            // Respect student's shareConsent when showing context to the helper team
            description: t.shareConsent === 'full' ? t.description : s.note,
        };
        return plain;
    });

    res.json({
        requests: pendingTickets.map(serializeTicketForCoordinator),
        subTasks: formattedSubTasks,
    });
}

export async function acceptRequest(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const idOrCode = String(req.params.id || '');
    const existing = await Ticket.findOne({
        ...findTicketQuery(idOrCode),
        status: 'Pending',
        acceptedBy: null,
        $or: [{ category: req.user.category }, { isEmergencyPinned: true }],
    }).populate('student', 'name userId email phone honourScore avatarUrl');

    if (!existing) {
        res.status(409).json({
            error: 'This ticket has already been accepted by another coordinator or is no longer pending.',
        });
        return;
    }

    const decision = ['Confirm', 'Raise', 'Lower'].includes(req.body?.decision) ? req.body.decision : 'Confirm';
    const rawReason = typeof req.body?.urgencyReason === 'string' ? req.body.urgencyReason.trim() : '';
    if ((decision === 'Raise' || decision === 'Lower') && (!rawReason || rawReason.length < 3)) {
        res.status(400).json({ error: 'Please include a short reason when raising or lowering urgency.' });
        return;
    }
    const reason = rawReason || 'Confirmed initial urgency level after triage review.';

    let targetLevel = Number(req.body?.verifiedLevel);
    if (![1, 2, 3, 4].includes(targetLevel)) {
        targetLevel = existing.claimedUrgencyLevel || existing.urgencyLevel || 2;
    }
    const urgencyStatus = decision === 'Raise' ? 'Raised' : decision === 'Lower' ? 'Lowered' : 'Confirmed';

    const evalAgain = evaluateTicketUrgency({
        category: existing.category,
        description: existing.description,
        formAnswers: existing.formAnswers || {},
        urgencyAnswers: existing.urgencyAnswers || {},
        honourScore: existing.student?.honourScore ?? 100,
        verifiedUrgencyLevel: targetLevel,
        urgencyStatus,
        now: existing.createdAt,
    });

    const now = new Date();
    const updated = await Ticket.findOneAndUpdate({
        _id: existing._id,
        status: 'Pending',
        acceptedBy: null,
    }, {
        $set: {
            status: 'Accepted',
            acceptedBy: req.user._id,
            acceptedAt: now,
            firstResponseAt: existing.firstResponseAt || now,
            lastActivityAt: now,
            isEmergencyPinned: false,
            verifiedUrgencyLevel: targetLevel,
            urgencyReviewedBy: req.user._id,
            urgencyReason: reason,
            urgencyStatus,
            urgencyLevel: evalAgain.urgencyLevel,
            priorityScore: evalAgain.priorityScore,
            priorityLabel: evalAgain.priorityLabel,
            rankReason: evalAgain.rankReason,
        },
    }, { new: true }).populate('student', 'name userId email phone honourScore avatarUrl');

    if (!updated) {
        res.status(409).json({ error: 'Another coordinator just accepted this request.' });
        return;
    }

    await User.updateOne({ _id: req.user._id }, { $set: { lastActiveAt: now } });

    await Interaction.create({
        ticket: updated._id,
        coordinator: req.user._id,
        type: 'urgency_review',
        payload: {
            urgencyStatus,
            verifiedUrgencyLevel: targetLevel,
            label: urgencyLevelLabel(targetLevel),
            reason,
        },
    });

    const nextStepText = urgencyStatus === 'Lowered'
        ? `While you wait, we prepared helpful self-guided tips and support options on your ticket. ${req.user.name} will still follow up with you.`
        : `${req.user.name} is reviewing your request now and will reach out soon.`;

    await Notification.create({
        user: updated.student._id,
        ticketId: updated.ticketId,
        title: `Urgency Reviewed (${urgencyLevelLabel(targetLevel)})`,
        message: `A coordinator reviewed your request ${updated.ticketId} and set it to ${urgencyLevelLabel(targetLevel)}. Here is what happens next: ${nextStepText}`,
        type: 'info',
    });

    await Promise.all([
        recordAuditLog({
            actor: req.user,
            action: 'accepted',
            ticket: updated._id,
            ticketCode: updated.ticketId,
            details: `Accepted ${updated.ticketId} with Verified Urgency: ${urgencyStatus} -> Level ${targetLevel} (${urgencyLevelLabel(targetLevel)}).`,
        }),
        recordAuditLog({
            actor: req.user,
            action: 'urgency_verified',
            ticket: updated._id,
            ticketCode: updated.ticketId,
            details: `${urgencyStatus} urgency to ${urgencyLevelLabel(targetLevel)}: ${reason}`,
        }),
    ]);

    res.json({ ticket: serializeTicketForCoordinator(updated) });
}

export async function getMyCases(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const cases = await Ticket.find({ acceptedBy: req.user._id })
        .populate('student', 'name userId email phone honourScore avatarUrl')
        .sort({ acceptedAt: -1, createdAt: -1 });
    const caseIds = cases.map((c) => c._id);

    const [interactions, subTasks, myAssignedSubTasks] = await Promise.all([
        Interaction.find({ ticket: { $in: caseIds } }).sort({ createdAt: 1 }),
        SubTask.find({ ticket: { $in: caseIds } })
            .populate('requestedBy', 'name userId category')
            .populate('acceptedBy', 'name userId category')
            .populate('waitsFor', 'category status note')
            .sort({ createdAt: 1 }),
        SubTask.find({ acceptedBy: req.user._id })
            .populate('requestedBy', 'name userId category')
            .populate('waitsFor', 'category status note')
            .populate({
            path: 'ticket',
            select: 'ticketId category description urgencyLevel priorityLabel shareConsent identityVisibility student',
            populate: { path: 'student', select: 'name userId honourScore' },
        })
            .sort({ status: 1, createdAt: -1 }),
    ]);

    const interactionMap = new Map();
    for (const inter of interactions) {
        const k = inter.ticket.toString();
        const list = interactionMap.get(k) || [];
        list.push(inter);
        interactionMap.set(k, list);
    }

    const subTaskMap = new Map();
    for (const st of subTasks) {
        const k = st.ticket.toString();
        const list = subTaskMap.get(k) || [];
        list.push(st);
        subTaskMap.set(k, list);
    }

    const enriched = cases.map((c) => {
        const serialized = serializeTicketForCoordinator(c);
        const linkedSubTasks = subTaskMap.get(c._id.toString()) || [];
        const hasOpenSubTasks = linkedSubTasks.some((s) => s.status === 'Pending' || s.status === 'Accepted');
        return {
            ...serialized,
            interactions: interactionMap.get(c._id.toString()) || [],
            subTasks: linkedSubTasks,
            hasOpenSubTasks,
        };
    });

    const formattedAssignedSubTasks = myAssignedSubTasks
        .filter((s) => Boolean(s.ticket))
        .map((s) => {
        const plain = s.toObject();
        const t = plain.ticket;
        plain.ticket = {
            _id: t._id,
            ticketId: t.ticketId,
            category: t.category,
            urgencyLevel: t.urgencyLevel,
            priorityLabel: t.priorityLabel,
            shareConsent: t.shareConsent,
            student: maskStudentForCoordinator(t.student, t.identityVisibility),
            description: t.shareConsent === 'full' ? t.description : s.note,
        };
        return plain;
    });

    res.json({ cases: enriched, assignedSubTasks: formattedAssignedSubTasks });
}

async function getOwnedCoordinatorTicket(req, idOrCode) {
    const ticket = await Ticket.findOne(findTicketQuery(idOrCode));
    if (!ticket)
        return { error: 'Ticket not found.', status: 404, ticket: null };
    if (!req.user || ticket.acceptedBy?.toString() !== req.user._id.toString()) {
        return { error: 'You are not assigned to this case.', status: 403, ticket: null };
    }
    return { error: null, status: 200, ticket };
}

export async function coordinatorCallAction(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const { error, status, ticket } = await getOwnedCoordinatorTicket(req, String(req.params.id || ''));
    if (!ticket) {
        res.status(status).json({ error });
        return;
    }
    const note = typeof req.body?.note === 'string' && req.body.note.trim()
        ? req.body.note.trim()
        : 'Your coordinator will call you shortly, or you may call this number.';
    const coordinatorPhone = typeof req.body?.phone === 'string' && req.body.phone.trim()
        ? req.body.phone.trim()
        : req.user.phone || 'Campus Desk';
    const now = new Date();
    const interaction = await Interaction.create({
        ticket: ticket._id,
        coordinator: req.user._id,
        type: 'call',
        payload: { coordinatorPhone, note },
    });
    ticket.lastActivityAt = now;
    ticket.firstResponseAt = ticket.firstResponseAt || now;
    if (ticket.status === 'Accepted') {
        ticket.status = 'In Progress';
    }
    await ticket.save();
    await User.updateOne({ _id: req.user._id }, { $set: { lastActiveAt: now } });
    await Notification.create({
        user: ticket.student,
        ticketId: ticket.ticketId,
        message: `Call update on ${ticket.ticketId}: ${req.user.name} shared phone ${coordinatorPhone}.`,
        type: 'info',
    });
    res.status(201).json({ interaction, ticket });
}

export async function coordinatorMeetAction(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const { error, status, ticket } = await getOwnedCoordinatorTicket(req, String(req.params.id || ''));
    if (!ticket) {
        res.status(status).json({ error });
        return;
    }
    const labId = typeof req.body?.labId === 'string' ? req.body.labId.trim() : '';
    const date = typeof req.body?.date === 'string' ? req.body.date.trim() : '';
    const slot = typeof req.body?.slot === 'string' ? req.body.slot.trim() : '';
    if (!labId || !date || !slot || !Types.ObjectId.isValid(labId)) {
        res.status(400).json({ error: 'Please pick a lab, date, and time slot.' });
        return;
    }
    const lab = await Lab.findById(labId);
    if (!lab) {
        res.status(404).json({ error: 'Selected lab not found.' });
        return;
    }
    const now = new Date();
    const interaction = await Interaction.create({
        ticket: ticket._id,
        coordinator: req.user._id,
        type: 'meet',
        payload: {
            labId: lab._id.toString(),
            labName: lab.name,
            location: lab.location,
            date,
            slot,
        },
    });
    ticket.lastActivityAt = now;
    ticket.firstResponseAt = ticket.firstResponseAt || now;
    if (ticket.status === 'Accepted') {
        ticket.status = 'In Progress';
    }
    await ticket.save();
    await User.updateOne({ _id: req.user._id }, { $set: { lastActiveAt: now } });
    await Notification.create({
        user: ticket.student,
        ticketId: ticket.ticketId,
        message: `In-person meeting scheduled for ${ticket.ticketId}: ${lab.name} on ${date} (${slot}).`,
        type: 'info',
    });
    res.status(201).json({ interaction, ticket });
}

export async function coordinatorBlockAction(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const { error, status, ticket } = await getOwnedCoordinatorTicket(req, String(req.params.id || ''));
    if (!ticket) {
        res.status(status).json({ error });
        return;
    }
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    const disposition = req.body?.disposition === 'return' ? 'return' : 'close';
    if (!reason || reason.length < 4) {
        res.status(400).json({ error: 'Please provide a clear reason before blocking.' });
        return;
    }
    const now = new Date();
    await Interaction.create({
        ticket: ticket._id,
        coordinator: req.user._id,
        type: 'block',
        payload: { reason, disposition },
    });
    ticket.lastActivityAt = now;
    if (disposition === 'return') {
        ticket.status = 'Pending';
        ticket.acceptedBy = null;
        ticket.acceptedAt = null;
        ticket.blockedReason = reason;
        ticket.returnedCount = (ticket.returnedCount || 0) + 1;
        await ticket.save();
        await Notification.create({
            user: ticket.student,
            ticketId: ticket.ticketId,
            message: `${ticket.ticketId} was returned to the coordinator queue for another reviewer.`,
            type: 'warning',
        });
    }
    else {
        ticket.status = 'Blocked';
        ticket.blockedReason = reason;
        await ticket.save();
        await Notification.create({
            user: ticket.student,
            ticketId: ticket.ticketId,
            message: `Update on ${ticket.ticketId}: This request was reviewed and could not be accepted.`,
            type: 'warning',
        });
    }
    await recordAuditLog({
        actor: req.user,
        action: 'blocked',
        ticket: ticket._id,
        ticketCode: ticket.ticketId,
        details: `${disposition === 'return' ? 'Returned to queue' : 'Blocked case'}: ${reason}`,
    });
    res.json({ ticket });
}

export async function coordinatorReturnAction(req, res) {
    req.body = {
        ...(req.body || {}),
        disposition: 'return',
        reason: typeof req.body?.reason === 'string' && req.body.reason.trim()
            ? req.body.reason.trim()
            : 'Returned to All Requests queue for another coordinator.',
    };
    await coordinatorBlockAction(req, res);
}

export async function coordinatorTransferAction(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const { error, status, ticket } = await getOwnedCoordinatorTicket(req, String(req.params.id || ''));
    if (!ticket) {
        res.status(status).json({ error });
        return;
    }
    const toCategory = typeof req.body?.toCategory === 'string' ? req.body.toCategory.trim() : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!WELLBEING_CATEGORIES.includes(toCategory)) {
        res.status(400).json({ error: 'Please select a valid target category.' });
        return;
    }
    if (toCategory === ticket.category) {
        res.status(400).json({ error: 'Select a different category to transfer this request.' });
        return;
    }
    if (!reason || reason.length < 4) {
        res.status(400).json({ error: 'Please provide a reason for transferring this request.' });
        return;
    }
    const fromCategory = ticket.category;
    const now = new Date();
    ticket.transferHistory.push({
        fromCategory,
        toCategory,
        reason,
        by: req.user._id,
        byName: req.user.name,
        at: now,
    });
    ticket.transferCount = (ticket.transferCount || 0) + 1;
    ticket.category = toCategory;
    ticket.status = 'Pending';
    ticket.acceptedBy = null;
    ticket.acceptedAt = null;
    ticket.escalated = false;
    ticket.escalatedStage2 = false;
    ticket.lastActivityAt = now;
    await ticket.save();

    await Interaction.create({
        ticket: ticket._id,
        coordinator: req.user._id,
        type: 'transfer',
        payload: { fromCategory, toCategory, reason },
    });

    const targetCoords = await User.find({ role: 'coordinator', category: toCategory, isActive: true }).select('_id');
    const notifications = [
        {
            user: ticket.student,
            ticketId: ticket.ticketId,
            message: `Your request ${ticket.ticketId} was moved to the team that fits best (${toCategory}). All your answers and chat history were kept, and this never affects your Honour Score.`,
            type: 'info',
        },
        ...targetCoords.map((c) => ({
            user: c._id,
            ticketId: ticket.ticketId,
            message: `Transferred request ${ticket.ticketId} arrived in ${toCategory} from ${fromCategory}.`,
            type: 'info',
        })),
    ];
    await Notification.insertMany(notifications);

    await recordAuditLog({
        actor: req.user,
        action: 'transferred',
        ticket: ticket._id,
        ticketCode: ticket.ticketId,
        details: `Transferred ${ticket.ticketId} from ${fromCategory} to ${toCategory}. Reason: ${reason}`,
    });

    res.json({ ticket });
}

export async function createCaseSubTask(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const { error, status, ticket } = await getOwnedCoordinatorTicket(req, String(req.params.id || ''));
    if (!ticket) {
        res.status(status).json({ error });
        return;
    }
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    const waitsForRaw = typeof req.body?.waitsFor === 'string' ? req.body.waitsFor.trim() : '';
    if (!WELLBEING_CATEGORIES.includes(category)) {
        res.status(400).json({ error: 'Please select a valid category for support.' });
        return;
    }
    if (!note || note.length < 4) {
        res.status(400).json({ error: 'Please include a short note explaining what support is needed.' });
        return;
    }
    let waitsForId = null;
    if (waitsForRaw && Types.ObjectId.isValid(waitsForRaw)) {
        const dep = await SubTask.findOne({ _id: waitsForRaw, ticket: ticket._id });
        if (dep) {
            waitsForId = dep._id;
        }
    }

    const needsStudentApproval = ticket.shareConsent === 'ask_first';
    const now = new Date();
    const subTask = await SubTask.create({
        ticket: ticket._id,
        requestedBy: req.user._id,
        category,
        note,
        status: 'Pending',
        consentApproved: !needsStudentApproval,
        consentDeclined: false,
        waitsFor: waitsForId,
        lastActivityAt: now,
    });
    ticket.lastActivityAt = now;
    await ticket.save();

    await Interaction.create({
        ticket: ticket._id,
        coordinator: req.user._id,
        type: 'subtask',
        payload: { category, note, subTaskId: subTask._id.toString() },
    });

    if (needsStudentApproval) {
        await Notification.create({
            user: ticket.student,
            ticketId: ticket.ticketId,
            title: 'Cross-Team Support Approval Needed',
            message: `${req.user.name} asked to involve ${category} on ${ticket.ticketId}. Open the ticket to approve or decline.`,
            type: 'info',
        });
    }
    else {
        const targetCoords = await User.find({ role: 'coordinator', category, isActive: true }).select('_id');
        if (targetCoords.length > 0) {
            await Notification.insertMany(targetCoords.map((c) => ({
                user: c._id,
                ticketId: ticket.ticketId,
                message: `New Support Request (${category}) from ${req.user.name} on ${ticket.ticketId}.`,
                type: 'info',
            })));
        }
    }

    await recordAuditLog({
        actor: req.user,
        action: 'subtask_created',
        ticket: ticket._id,
        ticketCode: ticket.ticketId,
        details: `Requested ${category} support SubTask on ${ticket.ticketId}${needsStudentApproval ? ' (awaiting student consent)' : ''}.`,
    });

    res.status(201).json({ subTask });
}

export async function acceptSubTask(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const subTaskId = String(req.params.subTaskId || '');
    if (!Types.ObjectId.isValid(subTaskId)) {
        res.status(400).json({ error: 'Invalid support request ID.' });
        return;
    }
    const now = new Date();
    const updated = await SubTask.findOneAndUpdate({
        _id: subTaskId,
        category: req.user.category,
        status: 'Pending',
        consentApproved: true,
        acceptedBy: null,
    }, {
        $set: {
            status: 'Accepted',
            acceptedBy: req.user._id,
            acceptedAt: now,
            lastActivityAt: now,
        },
    }, { new: true }).populate('ticket', 'ticketId student');
    if (!updated) {
        res.status(409).json({ error: 'Support request was already claimed or requires student approval.' });
        return;
    }
    await User.updateOne({ _id: req.user._id }, { $set: { lastActiveAt: now } });
    await Notification.create({
        user: updated.requestedBy,
        ticketId: updated.ticket?.ticketId || '',
        message: `${req.user.name} accepted your ${updated.category} support request on ${updated.ticket?.ticketId || 'ticket'}.`,
        type: 'info',
    });
    if (updated.ticket?.student) {
        await Notification.create({
            user: updated.ticket.student,
            ticketId: updated.ticket.ticketId,
            message: `${updated.category} coordinator ${req.user.name} joined to support ${updated.ticket.ticketId}.`,
            type: 'info',
        });
    }
    await recordAuditLog({
        actor: req.user,
        action: 'subtask_updated',
        ticket: updated.ticket?._id || null,
        ticketCode: updated.ticket?.ticketId || '',
        details: `Accepted ${updated.category} support SubTask.`,
    });
    res.json({ subTask: updated });
}

export async function completeSubTask(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const subTaskId = String(req.params.subTaskId || '');
    if (!Types.ObjectId.isValid(subTaskId)) {
        res.status(400).json({ error: 'Invalid support request ID.' });
        return;
    }
    const nextStatus = req.body?.status === 'Declined' ? 'Declined' : 'Done';
    const responseText = typeof req.body?.response === 'string' ? req.body.response.trim() : '';
    if (!responseText || responseText.length < 3) {
        res.status(400).json({ error: 'Please provide a short response summary before closing this support request.' });
        return;
    }
    const subTask = await SubTask.findById(subTaskId).populate('ticket', 'ticketId student');
    if (!subTask) {
        res.status(404).json({ error: 'Support request not found.' });
        return;
    }
    if (subTask.acceptedBy?.toString() !== req.user._id.toString()) {
        res.status(403).json({ error: 'Only the assigned helper coordinator can complete this support request.' });
        return;
    }
    const now = new Date();
    subTask.status = nextStatus;
    subTask.response = responseText;
    subTask.completedAt = now;
    subTask.lastActivityAt = now;
    subTask.isBlocking = false;
    subTask.escalated = false;
    await subTask.save();

    await Notification.create({
        user: subTask.requestedBy,
        ticketId: subTask.ticket?.ticketId || '',
        message: `${subTask.category} support request on ${subTask.ticket?.ticketId || 'ticket'} marked ${nextStatus}: ${responseText}`,
        type: nextStatus === 'Declined' ? 'warning' : 'info',
    });
    if (subTask.ticket?.student) {
        await Notification.create({
            user: subTask.ticket.student,
            ticketId: subTask.ticket.ticketId,
            message: `${subTask.category} completed their support step on ${subTask.ticket.ticketId}.`,
            type: 'info',
        });
    }
    await recordAuditLog({
        actor: req.user,
        action: 'subtask_updated',
        ticket: subTask.ticket?._id || null,
        ticketCode: subTask.ticket?.ticketId || '',
        details: `Marked ${subTask.category} SubTask ${nextStatus}: ${responseText}`,
    });
    res.json({ subTask });
}

export async function coordinatorResolveAction(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const { error, status, ticket } = await getOwnedCoordinatorTicket(req, String(req.params.id || ''));
    if (!ticket) {
        res.status(status).json({ error });
        return;
    }
    const openSubTasks = await SubTask.countDocuments({
        ticket: ticket._id,
        status: { $in: ['Pending', 'Accepted'] },
    });
    if (openSubTasks > 0) {
        res.status(400).json({
            error: `Cannot mark this ticket Resolved while ${openSubTasks} linked support SubTask(s) are still Pending or Accepted.`,
        });
        return;
    }
    const now = new Date();
    ticket.status = 'Resolved';
    ticket.resolvedAt = now;
    ticket.lastActivityAt = now;
    await ticket.save();

    await Notification.create({
        user: ticket.student,
        ticketId: ticket.ticketId,
        message: `Your ticket ${ticket.ticketId} was marked resolved by ${req.user.name}. Share a quick feedback rating in History.`,
        type: 'feedback',
    });
    await recordAuditLog({
        actor: req.user,
        action: 'resolved',
        ticket: ticket._id,
        ticketCode: ticket.ticketId,
        details: `Resolved ticket ${ticket.ticketId}.`,
    });
    res.json({ ticket });
}

export async function getLabs(_req, res) {
    const labs = await Lab.find().sort({ name: 1 });
    res.json({ labs });
}

export async function createHonourRequest(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const studentObjectId = typeof req.body?.studentId === 'string' ? req.body.studentId.trim() : '';
    const ticketIdRaw = typeof req.body?.ticketId === 'string' ? req.body.ticketId.trim() : '';
    const points = Number(req.body?.points || 0);
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    if (!studentObjectId || !Types.ObjectId.isValid(studentObjectId)) {
        res.status(400).json({ error: 'Please select a valid student.' });
        return;
    }
    if (!Number.isFinite(points) || points < 1 || points > MAX_HONOUR_PENALTY_POINTS) {
        res.status(400).json({ error: `Points must be between 1 and ${MAX_HONOUR_PENALTY_POINTS} per Fair Honour Policy.` });
        return;
    }
    if (!description || description.length < 5) {
        res.status(400).json({ error: 'Please provide a clear description for the Admin.' });
        return;
    }
    const student = await User.findById(studentObjectId);
    if (!student || student.role !== 'student') {
        res.status(404).json({ error: 'Student not found.' });
        return;
    }
    let ticketDoc = null;
    if (ticketIdRaw) {
        ticketDoc = await Ticket.findOne(findTicketQuery(ticketIdRaw));
        const protection = evaluatePenaltyProtection({ ticket: ticketDoc });
        if (protection.blocked) {
            res.status(400).json({ error: protection.reason });
            return;
        }
    }
    const requestDoc = await HonourRequest.create({
        student: student._id,
        coordinator: req.user._id,
        ticket: ticketDoc ? ticketDoc._id : null,
        points: Math.round(points),
        description,
        status: 'Pending',
    });
    const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
    if (admins.length > 0) {
        await Notification.insertMany(admins.map((a) => ({
            user: a._id,
            ticketId: ticketDoc?.ticketId || '',
            message: `${req.user.name} requested a -${Math.round(points)} honour adjustment for ${student.userId}.`,
            type: 'honour',
        })));
    }
    await recordAuditLog({
        actor: req.user,
        action: 'honour_requested',
        ticket: ticketDoc?._id || null,
        ticketCode: ticketDoc?.ticketId || '',
        details: `Submitted HonourRequest (-${Math.round(points)} pts) for ${student.userId}.`,
    });
    res.status(201).json({ honourRequest: requestDoc });
}

export async function getMyHonourRequests(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const requests = await HonourRequest.find({ coordinator: req.user._id })
        .populate('student', 'name userId email honourScore')
        .populate('ticket', 'ticketId category status')
        .sort({ createdAt: -1 });
    res.json({ requests });
}

// Coordinator Student Management (CRUD)
export async function listStudents(_req, res) {
    const students = await User.find({ role: 'student' })
        .select('-passwordHash')
        .sort({ isActive: -1, createdAt: -1 });
    res.json({ students: students.map(serializeUser) });
}

export async function createStudent(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const requestedId = typeof req.body?.userId === 'string' ? req.body.userId.trim().toUpperCase() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    if (!name || !email) {
        res.status(400).json({ error: 'Name and email are required.' });
        return;
    }
    const userId = requestedId || (await generateStudentId());
    const existing = await User.findOne({ $or: [{ email }, { userId }] });
    if (existing) {
        res.status(409).json({
            error: existing.userId === userId
                ? `Student ID ${userId} is already in use.`
                : `Email ${email} is already registered.`,
        });
        return;
    }
    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(temporaryPassword, 10);
    const student = await User.create({
        userId,
        name,
        email,
        phone,
        passwordHash,
        role: 'student',
        category: '',
        seniority: '',
        seniorityRank: 999,
        isActive: true,
        mustChangePassword: true,
        honourScore: 100,
        avatarUrl: '/src/assets/images/avatar_student_ravi_1796925374680.jpg',
        createdBy: req.user._id,
    });
    const emailResult = await sendCredentialEmail({
        to: email,
        name,
        role: 'student',
        userId,
        temporaryPassword,
    });
    await recordAuditLog({
        actor: req.user,
        action: 'user_created',
        details: `Registered student ${name} (${userId}).`,
    });
    res.status(201).json({
        student: serializeUser(student),
        emailStatus: emailResult,
        ...(env.DEMO_MODE
            ? {
                demoCredentials: {
                    userId,
                    temporaryPassword,
                    email,
                },
            }
            : {}),
    });
}

export async function updateStudent(req, res) {
    const id = String(req.params.id || '');
    if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid student ID.' });
        return;
    }
    const student = await User.findOne({ _id: id, role: 'student' });
    if (!student) {
        res.status(404).json({ error: 'Student not found.' });
        return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
        student.name = req.body.name.trim();
    }
    if (typeof req.body?.email === 'string' && req.body.email.trim()) {
        student.email = req.body.email.trim().toLowerCase();
    }
    if (typeof req.body?.phone === 'string') {
        student.phone = req.body.phone.trim();
    }
    if (typeof req.body?.isActive === 'boolean') {
        student.isActive = req.body.isActive;
    }
    await student.save();
    res.json({ student: serializeUser(student) });
}

export async function softDeleteStudent(req, res) {
    const id = String(req.params.id || '');
    if (!Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid student ID.' });
        return;
    }
    const student = await User.findOneAndUpdate({ _id: id, role: 'student' }, { $set: { isActive: false } }, { new: true });
    if (!student) {
        res.status(404).json({ error: 'Student not found.' });
        return;
    }
    await recordAuditLog({
        actor: req.user,
        action: 'user_deleted',
        details: `Deactivated student ${student.name} (${student.userId}).`,
    });
    res.json({ student: serializeUser(student) });
}
