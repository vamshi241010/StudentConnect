import mongoose, { Schema } from 'mongoose';

export const WELLBEING_CATEGORIES = [
    'Financial Well-being',
    'Mental and Emotional',
    'Physical Well-being',
    'Academic',
    'Social and Personal',
];

const UserSchema = new Schema({
    userId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: '', trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['student', 'coordinator', 'admin'], required: true },
    category: { type: String, default: '' },
    seniority: { type: String, enum: ['senior', 'junior', ''], default: '' },
    seniorityRank: { type: Number, default: 999 },
    dutyStatus: { type: String, enum: ['Available', 'Busy', 'Off duty'], default: 'Available' },
    lastActiveAt: { type: Date, default: Date.now },
    isActive: { type: Boolean, default: true },
    mustChangePassword: { type: Boolean, default: true },
    honourScore: { type: Number, default: 100, min: 0, max: 100 },
    avatarUrl: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: { createdAt: true, updatedAt: false } });

const TicketSchema = new Schema({
    ticketId: { type: String, required: true, unique: true },
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    category: { type: String, enum: WELLBEING_CATEGORIES, required: true },
    formAnswers: { type: Schema.Types.Mixed, default: {} },
    urgencyAnswers: { type: Schema.Types.Mixed, default: {} },
    description: { type: String, required: true },
    // Urgency tracking (claimed vs coordinator-verified)
    claimedUrgencyLevel: { type: Number, enum: [1, 2, 3, 4], default: 2 },
    verifiedUrgencyLevel: { type: Number, enum: [1, 2, 3, 4], default: null },
    urgencyReviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    urgencyReason: { type: String, default: '' },
    urgencyStatus: {
        type: String,
        enum: ['Unreviewed', 'Confirmed', 'Raised', 'Lowered'],
        default: 'Unreviewed',
    },
    urgencyLevel: { type: Number, enum: [1, 2, 3, 4], default: 2 },
    priorityScore: { type: Number, default: 60 },
    priorityLabel: { type: String, enum: ['Critical', 'High', 'Medium', 'Low'], default: 'Medium' },
    rankReason: { type: String, default: '' },
    hasDangerFlag: { type: Boolean, default: false },
    isEmergencyPinned: { type: Boolean, default: false },
    status: {
        type: String,
        enum: ['Pending', 'Accepted', 'In Progress', 'Resolved', 'Blocked'],
        default: 'Pending',
    },
    isUrgentReminder: { type: Boolean, default: false },
    // Privacy & consent
    shareConsent: {
        type: String,
        enum: ['full', 'needed_only', 'ask_first'],
        default: 'needed_only',
    },
    identityVisibility: {
        type: String,
        enum: ['name', 'id_only'],
        default: 'name',
    },
    // Ownership & transfer
    acceptedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    acceptedAt: { type: Date, default: null },
    firstResponseAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    lastActivityAt: { type: Date, default: Date.now },
    blockedReason: { type: String, default: '' },
    returnedCount: { type: Number, default: 0 },
    transferCount: { type: Number, default: 0 },
    transferHistory: [
        {
            fromCategory: String,
            toCategory: String,
            reason: String,
            by: { type: Schema.Types.ObjectId, ref: 'User' },
            byName: String,
            at: { type: Date, default: Date.now },
        },
    ],
    // Escalation tracking
    escalated: { type: Boolean, default: false },
    escalatedAt: { type: Date, default: null },
    escalatedStage2: { type: Boolean, default: false },
    escalatedStage2At: { type: Date, default: null },
    acceptedIdleReminderCount: { type: Number, default: 0 },
    // Feedback & Well-being Check-ins
    feedbackRating: { type: Number, min: 1, max: 5, default: null },
    feedbackNote: { type: String, default: '' },
    studentRating: { type: Number, min: 1, max: 5, default: null },
    studentRatingNote: { type: String, default: '' },
    checkInRatings: [
        {
            rating: { type: Number, min: 1, max: 5 },
            note: { type: String, default: '' },
            createdAt: { type: Date, default: Date.now },
        },
    ],
    checkInPromptSent: { type: Boolean, default: false },
}, { timestamps: true });

const SubTaskSchema = new Schema({
    ticket: { type: Schema.Types.ObjectId, ref: 'Ticket', required: true },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    category: { type: String, enum: WELLBEING_CATEGORIES, required: true },
    note: { type: String, required: true, trim: true },
    status: {
        type: String,
        enum: ['Pending', 'Accepted', 'Done', 'Declined'],
        default: 'Pending',
    },
    consentApproved: { type: Boolean, default: true },
    consentDeclined: { type: Boolean, default: false },
    acceptedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    acceptedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    lastActivityAt: { type: Date, default: Date.now },
    response: { type: String, default: '' },
    waitsFor: { type: Schema.Types.ObjectId, ref: 'SubTask', default: null },
    escalated: { type: Boolean, default: false },
    escalatedAt: { type: Date, default: null },
    escalatedAdminNotified: { type: Boolean, default: false },
    isBlocking: { type: Boolean, default: false },
}, { timestamps: true });

const InteractionSchema = new Schema({
    ticket: { type: Schema.Types.ObjectId, ref: 'Ticket', required: true },
    coordinator: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: {
        type: String,
        enum: ['chat', 'call', 'meet', 'block', 'transfer', 'urgency_review', 'subtask', 'checkin'],
        required: true,
    },
    payload: { type: Schema.Types.Mixed, default: {} },
}, { timestamps: { createdAt: true, updatedAt: false } });

const ChatMessageSchema = new Schema({
    ticket: { type: Schema.Types.ObjectId, ref: 'Ticket', required: true },
    sender: { type: String, enum: ['student', 'coordinator'], required: true },
    senderUser: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

const LabSchema = new Schema({
    name: { type: String, required: true, unique: true },
    location: { type: String, required: true },
    availableSlots: { type: [String], default: [] },
});

const HonourRequestSchema = new Schema({
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    coordinator: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    ticket: { type: Schema.Types.ObjectId, ref: 'Ticket', default: null },
    urgentAlert: { type: Schema.Types.ObjectId, ref: 'UrgentAlert', default: null },
    points: { type: Number, required: true, min: 1, max: 10 },
    description: { type: String, required: true, trim: true },
    status: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
    adminNote: { type: String, default: '' },
}, { timestamps: { createdAt: true, updatedAt: false } });

const HonourEventSchema = new Schema({
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    ticket: { type: Schema.Types.ObjectId, ref: 'Ticket', default: null },
    honourRequest: { type: Schema.Types.ObjectId, ref: 'HonourRequest', default: null },
    kind: { type: String, enum: ['warning', 'penalty', 'restoration'], default: 'penalty' },
    change: { type: Number, required: true },
    previousScore: { type: Number, required: true },
    newScore: { type: Number, required: true },
    reason: { type: String, required: true },
    actor: { type: String, default: 'System' },
}, { timestamps: { createdAt: true, updatedAt: false } });

const AppealSchema = new Schema({
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    honourEvent: { type: Schema.Types.ObjectId, ref: 'HonourEvent', default: null },
    ticket: { type: Schema.Types.ObjectId, ref: 'Ticket', default: null },
    type: { type: String, enum: ['honour_decrease', 'blocked_ticket'], required: true },
    reason: { type: String, required: true, trim: true },
    status: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
    adminNote: { type: String, default: '' },
}, { timestamps: { createdAt: true, updatedAt: false } });

const UrgentAlertSchema = new Schema({
    ticket: { type: Schema.Types.ObjectId, ref: 'Ticket', default: null },
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    description: { type: String, required: true },
    phone: { type: String, default: '' },
    hasDangerFlag: { type: Boolean, default: false },
    status: { type: String, enum: ['Ringing', 'Accepted', 'TimedOut'], default: 'Ringing' },
    currentWave: { type: Number, enum: [1, 2, 3, 4], default: 1 },
    waveStartedAt: { type: Date, default: Date.now },
    ringingCoordinators: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    passedCoordinators: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    startedAt: { type: Date, default: Date.now },
    acceptedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    acceptedAt: { type: Date, default: null },
    timedOutAt: { type: Date, default: null },
    helplineShown: { type: Boolean, default: true },
    falseAlertMarked: { type: Boolean, default: false },
    falseAlertOutcome: { type: String, enum: ['', 'warning_only', 'honour_requested'], default: '' },
});

const UrgentLogSchema = new Schema({
    alert: { type: Schema.Types.ObjectId, ref: 'UrgentAlert', required: true },
    wave: { type: Number, enum: [1, 2, 3, 4], required: true },
    coordinatorsRung: [
        {
            coordinator: { type: Schema.Types.ObjectId, ref: 'User' },
            name: String,
            userId: String,
            dutyStatus: String,
        },
    ],
    passedCoordinators: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    outcome: {
        type: String,
        enum: ['ringing', 'wave_advanced', 'accepted', 'timed_out'],
        default: 'ringing',
    },
    acceptedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    responseTimeSeconds: { type: Number, default: null },
    timestamp: { type: Date, default: Date.now },
});

const AuditLogSchema = new Schema({
    actor: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, default: 'System' },
    actorUserId: { type: String, default: 'SYS' },
    actorRole: { type: String, default: 'system' },
    action: {
        type: String,
        enum: [
            'viewed',
            'accepted',
            'transferred',
            'blocked',
            'resolved',
            'honour_requested',
            'honour_decided',
            'password_changed',
            'user_created',
            'user_deleted',
            'urgency_verified',
            'subtask_created',
            'subtask_updated',
            'escalated',
            'conversation_reported',
            'false_alert_marked',
            'settings_updated',
            'ticket_reassigned',
        ],
        required: true,
    },
    ticket: { type: Schema.Types.ObjectId, ref: 'Ticket', default: null },
    ticketCode: { type: String, default: '' },
    details: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
});

const ResourceSchema = new Schema({
    title: { type: String, required: true, trim: true },
    type: {
        type: String,
        enum: ['Breathing guide', 'Self-help guide', 'Checklist', 'Drop-in group', 'Contact'],
        required: true,
    },
    description: { type: String, required: true },
    categoryKeys: { type: [String], default: [] },
    link: { type: String, default: '' },
    steps: { type: [String], default: [] },
});

const SystemSettingsSchema = new Schema({
    key: { type: String, required: true, unique: true, default: 'global' },
    waveSize: { type: Number, default: 5, min: 1, max: 20 },
    waveSeconds: { type: Number, default: 30, min: 5, max: 300 },
    timeoutSeconds: { type: Number, default: 300, min: 15, max: 1800 },
    demoWaveSeconds: { type: Number, default: 10, min: 3, max: 120 },
    demoTimeoutSeconds: { type: Number, default: 35, min: 10, max: 600 },
    escalationLevel4Minutes: { type: Number, default: 2, min: 1, max: 120 },
    escalationLevel3Minutes: { type: Number, default: 10, min: 1, max: 240 },
    escalationLevel2Minutes: { type: Number, default: 60, min: 2, max: 720 },
    escalationLevel1Minutes: { type: Number, default: 240, min: 5, max: 1440 },
    subTaskIdleMinutes: { type: Number, default: 15, min: 1, max: 720 },
    acceptedIdleMinutes: { type: Number, default: 30, min: 1, max: 1440 },
    stage2Multiplier: { type: Number, default: 2, min: 1.5, max: 5 },
});

const NotificationSchema = new Schema({
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sender: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    sentByAdmin: { type: Boolean, default: false },
    audienceLabel: { type: String, default: '' },
    title: { type: String, default: '', trim: true },
    ticketId: { type: String, default: '' },
    alertId: { type: String, default: '' },
    message: { type: String, required: true },
    type: {
        type: String,
        enum: ['info', 'warning', 'urgent', 'honour', 'chat', 'feedback'],
        default: 'info',
    },
    read: { type: Boolean, default: false },
}, { timestamps: { createdAt: true, updatedAt: false } });

const HelplineSchema = new Schema({
    name: { type: String, required: true },
    number: { type: String, required: true },
    description: { type: String, required: true },
    category: { type: String, default: 'General' },
    order: { type: Number, default: 1 },
});

export const User = mongoose.models.User || mongoose.model('User', UserSchema);
export const Ticket = mongoose.models.Ticket || mongoose.model('Ticket', TicketSchema);
export const SubTask = mongoose.models.SubTask || mongoose.model('SubTask', SubTaskSchema);
export const Interaction = mongoose.models.Interaction || mongoose.model('Interaction', InteractionSchema);
export const ChatMessage = mongoose.models.ChatMessage || mongoose.model('ChatMessage', ChatMessageSchema);
export const Lab = mongoose.models.Lab || mongoose.model('Lab', LabSchema);
export const HonourRequest = mongoose.models.HonourRequest || mongoose.model('HonourRequest', HonourRequestSchema);
export const HonourEvent = mongoose.models.HonourEvent || mongoose.model('HonourEvent', HonourEventSchema);
export const Appeal = mongoose.models.Appeal || mongoose.model('Appeal', AppealSchema);
export const UrgentAlert = mongoose.models.UrgentAlert || mongoose.model('UrgentAlert', UrgentAlertSchema);
export const UrgentLog = mongoose.models.UrgentLog || mongoose.model('UrgentLog', UrgentLogSchema);
export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);
export const Resource = mongoose.models.Resource || mongoose.model('Resource', ResourceSchema);
export const SystemSettings = mongoose.models.SystemSettings || mongoose.model('SystemSettings', SystemSettingsSchema);
export const Notification = mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
export const Helpline = mongoose.models.Helpline || mongoose.model('Helpline', HelplineSchema);
