import bcrypt from 'bcryptjs';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';
import {
    Appeal,
    AuditLog,
    ChatMessage,
    Helpline,
    HonourEvent,
    HonourRequest,
    Interaction,
    Lab,
    Notification,
    Resource,
    SubTask,
    SystemSettings,
    Ticket,
    UrgentAlert,
    UrgentLog,
    User,
} from './models/index.js';
import { evaluateTicketUrgency, recomputePriorityWithLevel } from './rules/urgencyRules.js';

const AVATAR_RAVI = '/src/assets/images/avatar_student_ravi_1796925374680.jpg';
const AVATAR_MEENA = '/src/assets/images/avatar_student_meena_1796925375611.jpg';
const AVATAR_STAFF = '/src/assets/images/avatar_staff_advisor_1796925376425.jpg';
const AVATAR_OWNER = '/src/assets/images/avatar_case_owner_1796925374999.jpg';

export async function ensureSeeded(force = false) {
    if (!force) {
        const existingAdmin = await User.exists({ role: 'admin' });
        const existingResources = await Resource.countDocuments();
        if (existingAdmin && existingResources >= 10) {
            return;
        }
    }

    await Promise.all([
        User.deleteMany({}),
        Ticket.deleteMany({}),
        SubTask.deleteMany({}),
        Interaction.deleteMany({}),
        ChatMessage.deleteMany({}),
        Lab.deleteMany({}),
        HonourRequest.deleteMany({}),
        HonourEvent.deleteMany({}),
        Appeal.deleteMany({}),
        UrgentAlert.deleteMany({}),
        UrgentLog.deleteMany({}),
        AuditLog.deleteMany({}),
        Resource.deleteMany({}),
        SystemSettings.deleteMany({}),
        Notification.deleteMany({}),
        Helpline.deleteMany({}),
    ]);

    await SystemSettings.create({
        key: 'global',
        waveSize: 5,
        waveSeconds: 30,
        timeoutSeconds: 300,
        demoWaveSeconds: 10,
        demoTimeoutSeconds: 35,
        escalationLevel4Minutes: 2,
        escalationLevel3Minutes: 10,
        escalationLevel2Minutes: 60,
        escalationLevel1Minutes: 240,
        subTaskIdleMinutes: 15,
        acceptedIdleMinutes: 30,
        stage2Multiplier: 2,
    });

    const demoPass = 'Demo@2026';
    const passwordHash = await bcrypt.hash(demoPass, 10);

    // 1. ONE Admin only
    const admin = await User.create({
        userId: 'ADM-001',
        name: 'Admin Sam',
        email: 'admin@studentconnect.edu',
        phone: '+1-555-0100',
        passwordHash,
        role: 'admin',
        category: '',
        seniority: '',
        seniorityRank: 0,
        dutyStatus: 'Available',
        isActive: true,
        mustChangePassword: false,
        honourScore: 100,
        avatarUrl: AVATAR_OWNER,
    });

    // 2. 10 Coordinators with mixed dutyStatus
    const coordinatorSpecs = [
        { userId: 'CRD-101', name: 'Neha Finance', email: 'neha.finance@studentconnect.edu', phone: '+1-555-0111', category: 'Financial Well-being', seniority: 'senior', seniorityRank: 1, dutyStatus: 'Available' },
        { userId: 'CRD-102', name: 'Dr. Asha Rao', email: 'asha.mental@studentconnect.edu', phone: '+1-555-0112', category: 'Mental and Emotional', seniority: 'senior', seniorityRank: 2, dutyStatus: 'Available' },
        { userId: 'CRD-103', name: 'Nurse Priya', email: 'priya.health@studentconnect.edu', phone: '+1-555-0113', category: 'Physical Well-being', seniority: 'senior', seniorityRank: 3, dutyStatus: 'Available' },
        { userId: 'CRD-104', name: 'Prof. Kiran', email: 'kiran.academic@studentconnect.edu', phone: '+1-555-0114', category: 'Academic', seniority: 'senior', seniorityRank: 4, dutyStatus: 'Busy' },
        { userId: 'CRD-105', name: 'Sonia Affairs', email: 'sonia.social@studentconnect.edu', phone: '+1-555-0115', category: 'Social and Personal', seniority: 'senior', seniorityRank: 5, dutyStatus: 'Off duty' },
        { userId: 'CRD-106', name: 'Arjun Aid', email: 'arjun.finance@studentconnect.edu', phone: '+1-555-0116', category: 'Financial Well-being', seniority: 'junior', seniorityRank: 6, dutyStatus: 'Available' },
        { userId: 'CRD-107', name: 'Maya Wellness', email: 'maya.mental@studentconnect.edu', phone: '+1-555-0117', category: 'Mental and Emotional', seniority: 'junior', seniorityRank: 7, dutyStatus: 'Available' },
        { userId: 'CRD-108', name: 'Dr. Vikram Care', email: 'vikram.health@studentconnect.edu', phone: '+1-555-0118', category: 'Physical Well-being', seniority: 'junior', seniorityRank: 8, dutyStatus: 'Busy' },
        { userId: 'CRD-109', name: 'Divya Advisor', email: 'divya.academic@studentconnect.edu', phone: '+1-555-0119', category: 'Academic', seniority: 'junior', seniorityRank: 9, dutyStatus: 'Available' },
        { userId: 'CRD-110', name: 'Warden Dev', email: 'dev.social@studentconnect.edu', phone: '+1-555-0120', category: 'Social and Personal', seniority: 'junior', seniorityRank: 10, dutyStatus: 'Available' },
    ];
    const coordinators = [];
    for (const spec of coordinatorSpecs) {
        const coord = await User.create({
            ...spec,
            passwordHash,
            role: 'coordinator',
            isActive: true,
            mustChangePassword: false,
            honourScore: 100,
            avatarUrl: spec.seniority === 'senior' ? AVATAR_STAFF : AVATAR_OWNER,
            createdBy: admin._id,
        });
        coordinators.push(coord);
    }

    // 3. 13 Students (STU-101..STU-112 + STU-113 Nikhil with 1 prior gentle warning)
    const studentNames = [
        { userId: 'STU-101', name: 'Ravi Kumar', email: 'ravi@studentconnect.edu', phone: '+1-555-0201', honourScore: 94, avatar: AVATAR_RAVI },
        { userId: 'STU-102', name: 'Meena Sharma', email: 'meena@studentconnect.edu', phone: '+1-555-0202', honourScore: 86, avatar: AVATAR_MEENA },
        { userId: 'STU-103', name: 'Aarav Patel', email: 'aarav@studentconnect.edu', phone: '+1-555-0203', honourScore: 100, avatar: AVATAR_RAVI },
        { userId: 'STU-104', name: 'Ananya Verma', email: 'ananya@studentconnect.edu', phone: '+1-555-0204', honourScore: 92, avatar: AVATAR_MEENA },
        { userId: 'STU-105', name: 'Kabir Nair', email: 'kabir@studentconnect.edu', phone: '+1-555-0205', honourScore: 78, avatar: AVATAR_RAVI },
        { userId: 'STU-106', name: 'Diya Iyer', email: 'diya@studentconnect.edu', phone: '+1-555-0206', honourScore: 100, avatar: AVATAR_MEENA },
        { userId: 'STU-107', name: 'Rohan Das', email: 'rohan@studentconnect.edu', phone: '+1-555-0207', honourScore: 58, avatar: AVATAR_RAVI },
        { userId: 'STU-108', name: 'Ishita Roy', email: 'ishita@studentconnect.edu', phone: '+1-555-0208', honourScore: 96, avatar: AVATAR_MEENA },
        { userId: 'STU-109', name: 'Siddharth Menon', email: 'siddharth@studentconnect.edu', phone: '+1-555-0209', honourScore: 88, avatar: AVATAR_RAVI },
        { userId: 'STU-110', name: 'Tara Singh', email: 'tara@studentconnect.edu', phone: '+1-555-0210', honourScore: 100, avatar: AVATAR_MEENA },
        { userId: 'STU-111', name: 'Vikash Joshi', email: 'vikash@studentconnect.edu', phone: '+1-555-0211', honourScore: 74, avatar: AVATAR_RAVI },
        { userId: 'STU-112', name: 'Pooja Reddy', email: 'pooja@studentconnect.edu', phone: '+1-555-0212', honourScore: 90, avatar: AVATAR_MEENA },
        { userId: 'STU-113', name: 'Nikhil Rao', email: 'nikhil@studentconnect.edu', phone: '+1-555-0213', honourScore: 100, avatar: AVATAR_RAVI },
    ];
    const students = [];
    for (const s of studentNames) {
        const stu = await User.create({
            userId: s.userId,
            name: s.name,
            email: s.email,
            phone: s.phone,
            passwordHash,
            role: 'student',
            category: '',
            seniority: '',
            seniorityRank: 999,
            isActive: true,
            mustChangePassword: false,
            honourScore: s.honourScore,
            avatarUrl: s.avatar,
            createdBy: coordinators[0]._id,
        });
        students.push(stu);
    }

    // 4. Labs
    const labs = await Lab.insertMany([
        { name: 'Well-being Support Room A', location: 'Student Wellness Centre, Floor 2', availableSlots: ['09:30 AM – 10:15 AM', '11:00 AM – 11:45 AM', '02:00 PM – 02:45 PM', '04:00 PM – 04:45 PM'] },
        { name: 'Counseling Suite 104', location: 'North Academic Block, Room 104', availableSlots: ['09:00 AM – 09:45 AM', '10:30 AM – 11:15 AM', '01:30 PM – 02:15 PM', '03:30 PM – 04:15 PM'] },
        { name: 'Advising Pod B', location: 'Main Library Atrium, Mezzanine', availableSlots: ['10:00 AM – 10:30 AM', '11:30 AM – 12:00 PM', '02:30 PM – 03:00 PM', '04:30 PM – 05:00 PM'] },
        { name: 'Campus Care Lounge', location: 'Health & Residence Annex, Ground Floor', availableSlots: ['09:15 AM – 10:00 AM', '11:15 AM – 12:00 PM', '02:15 PM – 03:00 PM', '03:45 PM – 04:30 PM'] },
    ]);

    // 5. Helplines
    await Helpline.insertMany([
        { name: 'National Emergency Services (Placeholder)', number: '112 / 911 (Demo)', description: '24/7 immediate medical, fire, or campus safety emergency response.', category: 'Emergency', order: 1 },
        { name: 'Campus & National Mental Health Line (Placeholder)', number: '1800-555-0199 (Demo)', description: 'Free, confidential 24/7 emotional support and crisis counseling.', category: 'Mental Health', order: 2 },
        { name: 'Women & Child Support Helpline (Placeholder)', number: '1800-555-0181 (Demo)', description: 'Dedicated support for harassment, safety, and personal protection.', category: 'Safety', order: 3 },
        { name: 'Student Suicide-Prevention Lifeline (Placeholder)', number: '988-000-0144 (Demo)', description: 'Immediate, trained crisis responders ready to listen right now.', category: 'Crisis Prevention', order: 4 },
    ]);

    // 6. ~12 While-You-Wait Resources matched across all 5 categories
    await Resource.insertMany([
        {
            title: '4-7-8 Calm Breathing Reset',
            type: 'Breathing guide',
            description: 'A gentle 3-minute paced breathing exercise to lower physical stress and steady your heartbeat.',
            categoryKeys: ['Mental and Emotional', 'Physical Well-being', 'All'],
            steps: ['Sit upright with feet flat on the floor.', 'Inhale quietly through your nose for 4 seconds.', 'Hold your breath softly for 7 seconds.', 'Exhales steadily through your mouth for 8 seconds. Repeat 4 cycles.'],
        },
        {
            title: '5-4-3-2-1 Grounding Technique',
            type: 'Self-help guide',
            description: 'Anchor your thoughts in the present moment when feeling overwhelmed or panicked.',
            categoryKeys: ['Mental and Emotional', 'Social and Personal'],
            steps: ['Name 5 things you can see around you.', 'Notice 4 things you can physically touch.', 'Listen for 3 distinct sounds.', 'Identify 2 smells and 1 comforting thought.'],
        },
        {
            title: 'Peer Listening & Evening Drop-In Circle',
            type: 'Drop-in group',
            description: 'Informal, supportive student check-in space held Mon/Wed/Fri 5:00 PM at Wellness Centre Room 202.',
            categoryKeys: ['Mental and Emotional', 'Social and Personal'],
            steps: ['Walk in anytime between 5:00 PM and 6:30 PM.', 'No prior booking required; cameras/names optional.', 'Tea and quiet reflection corner available.'],
        },
        {
            title: 'Emergency Stipend & Fee Extension Checklist',
            type: 'Checklist',
            description: 'Documents and details to gather so Financial Well-being can approve an installment or emergency grant faster.',
            categoryKeys: ['Financial Well-being'],
            steps: ['Download current semester fee statement from portal.', 'Note your stipend/scholarship reference ID if delayed.', 'List urgent upcoming due dates within 14 days.'],
        },
        {
            title: 'Short-Term Textbook & Lab Kit Loan Desk',
            type: 'Contact',
            description: 'Library Annex Counter 3 lends required semester lab kits and core textbooks free of charge for up to 1 semester.',
            categoryKeys: ['Financial Well-being', 'Academic'],
            steps: ['Bring your Student ID to Library Annex Counter 3.', 'Mention your course code to reserve an open kit.'],
        },
        {
            title: 'Campus Health Clinic Same-Day Walk-In Info',
            type: 'Contact',
            description: 'Open 8:30 AM – 8:00 PM daily at Residence Annex Ground Floor; bring student ID for free consultation.',
            categoryKeys: ['Physical Well-being'],
            steps: ['For fever, injury, or migraine, report to Reception Window A.', 'Ask the desk for a rest room pass if you feel dizzy.'],
        },
        {
            title: 'Rest, Hydration & Symptom Log',
            type: 'Checklist',
            description: 'Track fever, headache, or medication timing while waiting for Nurse Priya or Dr. Vikram Care.',
            categoryKeys: ['Physical Well-being'],
            steps: ['Sip water or electrolyte fluid slowly every 20 minutes.', 'Write down when symptoms started and any medicines taken today.'],
        },
        {
            title: 'Medical Attendance & Deadline Extension Prep',
            type: 'Checklist',
            description: 'Step-by-step guide to prepare clean documentation for Academic coordinators and course instructors.',
            categoryKeys: ['Academic'],
            steps: ['Note exact course codes and missed assessment dates.', 'Gather clinic visit slip or date summary.', 'Draft two suggested make-up dates for your advisor.'],
        },
        {
            title: 'Structured Study Recovery Plan (3-Day Sprint)',
            type: 'Self-help guide',
            description: 'Break an overwhelming backlog or project crunch into manageable 45-minute focus blocks.',
            categoryKeys: ['Academic'],
            steps: ['List only the top 3 deliverables due this week.', 'Work 45 minutes, then take a 10-minute screen break.', 'Share blockers early with your Academic advisor.'],
        },
        {
            title: 'Hostel & Roommate Mediation Conversation Guide',
            type: 'Self-help guide',
            description: 'Practical neutral phrases for setting boundaries calmly before your coordinator mediation slot.',
            categoryKeys: ['Social and Personal'],
            steps: ['Focus on specific quiet/study hours rather than personal blame.', 'Write down 2 compromises you are comfortable with.', 'Let Sonia Affairs or Warden Dev join before tough talks if you prefer.'],
        },
        {
            title: 'Safe Walk & Campus Security Escort Desk',
            type: 'Contact',
            description: '24/7 campus escort service and confidential safety reporting kiosk at Main Gate & Hostel Block.',
            categoryKeys: ['Social and Personal', 'Physical Well-being'],
            steps: ['Call Campus Security Desk (+1-555-0190 Demo) anytime after dark.', 'Wait inside a lit reception hall until escort arrives.'],
        },
        {
            title: 'Sleep Wind-Down Routine (15 Minutes)',
            type: 'Self-help guide',
            description: 'Reduce racing thoughts before sleep by offloading tomorrow’s worries onto paper.',
            categoryKeys: ['Mental and Emotional', 'Academic', 'All'],
            steps: ['Dim screens 20 minutes before bed.', 'Write 3 items on a pad for tomorrow so your mind can let go.', 'Try 4-7-8 calm breathing for 2 minutes.'],
        },
    ]);

    // 7. 20+ Sample Tickets (including Verified Urgency, Transferred, Escalated, SubTask-linked, Mental > 3 days)
    const now = Date.now();
    const sampleTicketSpecs = [
        {
            ticketId: 'TKT-1001',
            studentIdx: 0, // Ravi
            category: 'Mental and Emotional',
            description: 'Struggling with sleeplessness and heavy anxiety ahead of lab finals.',
            formAnswers: { feelings: ['Anxiety', 'Burnout'], duration: 'More than 2 weeks', affecting: ['Sleep', 'Studies'], preferredContact: 'chat' },
            urgencyAnswers: { howUrgent: 'in a day or two', safeNow: 'yes', affectingDailyLife: 'a lot' },
            status: 'In Progress',
            coordIdx: 1,
            daysAgo: 4, // > 3 days so Mental Check-in prompt shows on Student View!
            urgencyStatus: 'Confirmed',
            verifiedUrgencyLevel: 3,
            urgencyReason: 'Verified High priority due to sleep impact and upcoming finals.',
            shareConsent: 'full',
            identityVisibility: 'name',
        },
        {
            ticketId: 'TKT-1002',
            studentIdx: 0,
            category: 'Academic',
            description: 'Need extension guidance for overlapping CS302 project and calculus midterm.',
            formAnswers: { issueType: 'Project or deadline problem', course: 'CS302' },
            urgencyAnswers: { howUrgent: 'this week', safeNow: 'yes', affectingDailyLife: 'somewhat' },
            status: 'Pending',
            coordIdx: null,
            daysAgo: 2,
            shareConsent: 'needed_only',
            identityVisibility: 'id_only',
        },
        {
            ticketId: 'TKT-1003',
            studentIdx: 0,
            category: 'Financial Well-being',
            description: 'Merit stipend disbursement is delayed and hostel mess fee is due Friday.',
            formAnswers: { issueType: 'Scholarship or stipend delay', amount: '12000', spokenToAccounts: 'yes' },
            urgencyAnswers: { howUrgent: 'in a day or two', safeNow: 'yes', affectingDailyLife: 'somewhat' },
            status: 'Resolved',
            coordIdx: 0,
            daysAgo: 18,
            rating: 5,
            urgencyStatus: 'Confirmed',
            verifiedUrgencyLevel: 3,
            urgencyReason: 'Confirmed 1–2 day turnaround before hostel deadline.',
        },
        {
            ticketId: 'TKT-1004',
            studentIdx: 1, // Meena
            category: 'Physical Well-being',
            description: 'Persistent migraine and dizziness since yesterday morning.',
            formAnswers: { concernType: 'Illness', severity: 'moderate', doctorToday: 'yes' },
            urgencyAnswers: { howUrgent: 'today', safeNow: 'yes', affectingDailyLife: 'a lot' },
            status: 'Pending',
            coordIdx: null,
            daysAgo: 0.1, // ~2.4h ago -> Escalated!
            escalated: true,
            shareConsent: 'ask_first',
            identityVisibility: 'name',
        },
        {
            ticketId: 'TKT-1005',
            studentIdx: 1,
            category: 'Social and Personal',
            description: 'Ongoing roommate conflict around late-night noise making it hard to rest.',
            formAnswers: { issueType: 'Roommate conflict', onCampus: 'yes', confidential: 'yes' },
            urgencyAnswers: { howUrgent: 'this week', safeNow: 'yes', affectingDailyLife: 'somewhat' },
            status: 'Accepted',
            coordIdx: 4,
            daysAgo: 3,
            urgencyStatus: 'Confirmed',
            verifiedUrgencyLevel: 2,
            urgencyReason: 'Scheduled peaceful mediation review.',
            shareConsent: 'needed_only',
        },
        {
            ticketId: 'TKT-1006',
            studentIdx: 2,
            category: 'Financial Well-being',
            description: 'Unable to afford required textbooks and lab kit this semester.',
            formAnswers: { issueType: 'Unable to afford essentials', amount: '4500', spokenToAccounts: 'no' },
            urgencyAnswers: { howUrgent: 'in a day or two', safeNow: 'yes', affectingDailyLife: 'a lot' },
            status: 'Pending',
            coordIdx: null,
            daysAgo: 1,
            transferCount: 1,
            transferFrom: 'Academic',
            transferReason: 'Academic advisor moved this to Financial Well-being for book grant support.',
        },
        {
            ticketId: 'TKT-1007',
            studentIdx: 3,
            category: 'Mental and Emotional',
            description: 'Feeling isolated after transferring mid-year and losing motivation.',
            formAnswers: { feelings: ['Loneliness', 'Low mood'], duration: '1-2 weeks', affecting: ['Studies'], preferredContact: 'meet' },
            urgencyAnswers: { howUrgent: 'this week', safeNow: 'yes', affectingDailyLife: 'somewhat' },
            status: 'Resolved',
            coordIdx: 1,
            daysAgo: 25,
            rating: 5,
            urgencyStatus: 'Confirmed',
            verifiedUrgencyLevel: 2,
            urgencyReason: 'Confirmed Medium priority for counseling welcome meeting.',
        },
        {
            ticketId: 'TKT-1008',
            studentIdx: 4,
            category: 'Academic',
            description: 'Attendance fell below 75% due to viral fever recovery last month.',
            formAnswers: { issueType: 'Attendance shortage', course: 'EC204' },
            urgencyAnswers: { howUrgent: 'this week', safeNow: 'yes', affectingDailyLife: 'somewhat' },
            status: 'Resolved',
            coordIdx: 3,
            daysAgo: 32,
            rating: 4,
            urgencyStatus: 'Lowered',
            verifiedUrgencyLevel: 2,
            urgencyReason: 'Exams are 3 weeks away; handled via normal advisor schedule.',
        },
        {
            ticketId: 'TKT-1009',
            studentIdx: 5,
            category: 'Physical Well-being',
            description: 'Ankle sprain from intramural sports, need ice pack & clinic check.',
            formAnswers: { concernType: 'Injury', severity: 'moderate', doctorToday: 'no' },
            urgencyAnswers: { howUrgent: 'in a day or two', safeNow: 'yes', affectingDailyLife: 'somewhat' },
            status: 'Resolved',
            coordIdx: 2,
            daysAgo: 12,
            rating: 5,
            urgencyStatus: 'Confirmed',
            verifiedUrgencyLevel: 3,
            urgencyReason: 'Confirmed clinic appointment check.',
        },
        {
            ticketId: 'TKT-1010',
            studentIdx: 6,
            category: 'Social and Personal',
            description: 'Duplicate request test entry submitted by mistake during orientation.',
            formAnswers: { issueType: 'Other', onCampus: 'not sure', confidential: 'no' },
            urgencyAnswers: { howUrgent: 'can wait', safeNow: 'yes', affectingDailyLife: 'not much' },
            status: 'Blocked',
            coordIdx: 9,
            daysAgo: 14,
            blockedReason: 'Duplicate accidental submission confirmed with student.',
        },
        {
            ticketId: 'TKT-1011',
            studentIdx: 7,
            category: 'Financial Well-being',
            description: 'Need split-installment approval for semester tuition balance.',
            formAnswers: { issueType: 'Fee payment issue', amount: '28000', spokenToAccounts: 'yes' },
            urgencyAnswers: { howUrgent: 'this week', safeNow: 'yes', affectingDailyLife: 'somewhat' },
            status: 'Resolved',
            coordIdx: 5,
            daysAgo: 40,
            rating: 5,
            urgencyStatus: 'Raised',
            verifiedUrgencyLevel: 3,
            urgencyReason: 'Raised priority because portal late fee window closed tomorrow.',
        },
        {
            ticketId: 'TKT-1012',
            studentIdx: 8,
            category: 'Mental and Emotional',
            description: 'Burnout and panic before oral thesis defense next Tuesday.',
            formAnswers: { feelings: ['Stress', 'Anxiety'], duration: '1-2 weeks', affecting: ['Sleep'], preferredContact: 'call' },
            urgencyAnswers: { howUrgent: 'in a day or two', safeNow: 'yes', affectingDailyLife: 'a lot' },
            status: 'Pending',
            coordIdx: null,
            daysAgo: 1,
        },
        {
            ticketId: 'TKT-1013',
            studentIdx: 9,
            category: 'Academic',
            description: 'Seeking peer tutoring options for Data Structures backlog exam.',
            formAnswers: { issueType: 'Backlogs', course: 'CS201' },
            urgencyAnswers: { howUrgent: 'can wait', safeNow: 'yes', affectingDailyLife: 'not much' },
            status: 'Pending',
            coordIdx: null,
            daysAgo: 2,
            transferCount: 1,
            transferFrom: 'Mental and Emotional',
            transferReason: 'Student prefers structured CS201 tutoring support from Academic team.',
        },
        {
            ticketId: 'TKT-1014',
            studentIdx: 10,
            category: 'Physical Well-being',
            description: 'Need refill prescription letter for daily asthma inhaler.',
            formAnswers: { concernType: 'Medication needed', severity: 'mild', doctorToday: 'no' },
            urgencyAnswers: { howUrgent: 'this week', safeNow: 'yes', affectingDailyLife: 'not much' },
            status: 'Resolved',
            coordIdx: 7,
            daysAgo: 21,
            rating: 4,
            urgencyStatus: 'Confirmed',
            verifiedUrgencyLevel: 2,
            urgencyReason: 'Standard prescription renewal.',
        },
        {
            ticketId: 'TKT-1015',
            studentIdx: 11,
            category: 'Social and Personal',
            description: 'Facing verbal harassment in hostel corridor; want confidential check-in.',
            formAnswers: { issueType: 'Harassment or bullying', onCampus: 'yes', confidential: 'yes' },
            urgencyAnswers: { howUrgent: 'in a day or two', safeNow: 'not sure', affectingDailyLife: 'a lot' },
            status: 'Pending',
            coordIdx: null,
            daysAgo: 0.2,
            identityVisibility: 'id_only',
            shareConsent: 'ask_first',
        },
        {
            ticketId: 'TKT-1016',
            studentIdx: 2,
            category: 'Academic',
            description: 'Difficulty keeping up with organic chemistry lab reports.',
            formAnswers: { issueType: 'Course difficulty', course: 'CH105' },
            urgencyAnswers: { howUrgent: 'this week', safeNow: 'yes', affectingDailyLife: 'somewhat' },
            status: 'Resolved',
            coordIdx: 8,
            daysAgo: 48,
            rating: 5,
        },
        {
            ticketId: 'TKT-1017',
            studentIdx: 3,
            category: 'Financial Well-being',
            description: 'Emergency travel grant inquiry after family medical visit.',
            formAnswers: { issueType: 'Other', amount: '6000', spokenToAccounts: 'no' },
            urgencyAnswers: { howUrgent: 'this week', safeNow: 'yes', affectingDailyLife: 'somewhat' },
            status: 'In Progress',
            coordIdx: 0,
            daysAgo: 4,
            urgencyStatus: 'Raised',
            verifiedUrgencyLevel: 3,
            urgencyReason: 'Raised for urgent family travel reimbursement review.',
        },
        {
            ticketId: 'TKT-1018',
            studentIdx: 4,
            category: 'Mental and Emotional',
            description: 'Looking for mindfulness workshop schedule and stress tips.',
            formAnswers: { feelings: ['Stress'], duration: 'Less than a week', affecting: ['Studies'], preferredContact: 'chat' },
            urgencyAnswers: { howUrgent: 'can wait', safeNow: 'yes', affectingDailyLife: 'not much' },
            status: 'Resolved',
            coordIdx: 6,
            daysAgo: 55,
            rating: 5,
        },
        {
            ticketId: 'TKT-1019',
            studentIdx: 5,
            category: 'Physical Well-being',
            description: 'Recurring knee pain during stairs climbing; physiotherapy referral needed.',
            formAnswers: { concernType: 'Ongoing condition', severity: 'moderate', doctorToday: 'no' },
            urgencyAnswers: { howUrgent: 'this week', safeNow: 'yes', affectingDailyLife: 'somewhat' },
            status: 'Accepted',
            coordIdx: 2,
            daysAgo: 5,
        },
        {
            ticketId: 'TKT-1020',
            studentIdx: 6,
            category: 'Academic',
            description: 'Need advisor sign-off for winter research internship credits.',
            formAnswers: { issueType: 'Other', course: 'RES400' },
            urgencyAnswers: { howUrgent: 'can wait', safeNow: 'yes', affectingDailyLife: 'not much' },
            status: 'Resolved',
            coordIdx: 3,
            daysAgo: 62,
            rating: 4,
        },
    ];

    const createdTickets = [];
    for (const spec of sampleTicketSpecs) {
        const createdAt = new Date(now - spec.daysAgo * 86_400_000);
        const stu = students[spec.studentIdx];
        const evalRes = evaluateTicketUrgency({
            category: spec.category,
            description: spec.description,
            formAnswers: spec.formAnswers,
            urgencyAnswers: spec.urgencyAnswers,
            honourScore: stu.honourScore,
            verifiedUrgencyLevel: spec.verifiedUrgencyLevel || null,
            urgencyStatus: spec.urgencyStatus || 'Unreviewed',
            now: createdAt,
        });

        let priorityScore = evalRes.priorityScore;
        let priorityLabel = evalRes.priorityLabel;
        let rankReason = evalRes.rankReason;
        if (spec.escalated) {
            const escRes = recomputePriorityWithLevel({
                level: evalRes.urgencyLevel,
                baseBonus: 30,
                honourScore: stu.honourScore,
                note: 'unclaimed past SLA limit',
                escalated: true,
            });
            priorityScore = escRes.priorityScore;
            priorityLabel = escRes.priorityLabel;
            rankReason = escRes.rankReason;
        }

        const coord = spec.coordIdx !== null ? coordinators[spec.coordIdx] : null;
        const acceptedAt = coord ? new Date(createdAt.getTime() + 18 * 60_000) : null;
        const t = await Ticket.create({
            ticketId: spec.ticketId,
            student: stu._id,
            category: spec.category,
            formAnswers: spec.formAnswers,
            urgencyAnswers: spec.urgencyAnswers,
            description: spec.description,
            claimedUrgencyLevel: evalRes.claimedUrgencyLevel,
            verifiedUrgencyLevel: spec.verifiedUrgencyLevel || null,
            urgencyReviewedBy: spec.verifiedUrgencyLevel && coord ? coord._id : null,
            urgencyReason: spec.urgencyReason || '',
            urgencyStatus: spec.urgencyStatus || 'Unreviewed',
            urgencyLevel: evalRes.urgencyLevel,
            priorityScore,
            priorityLabel,
            rankReason,
            hasDangerFlag: evalRes.hasDangerFlag,
            isEmergencyPinned: false,
            status: spec.status,
            isUrgentReminder: false,
            shareConsent: spec.shareConsent || 'needed_only',
            identityVisibility: spec.identityVisibility || 'name',
            acceptedBy: coord ? coord._id : null,
            acceptedAt,
            firstResponseAt: acceptedAt,
            lastActivityAt: acceptedAt || createdAt,
            resolvedAt: spec.status === 'Resolved' ? new Date(createdAt.getTime() + 14 * 3_600_000) : null,
            blockedReason: spec.blockedReason || '',
            transferCount: spec.transferCount || 0,
            transferHistory: spec.transferCount
                ? [{
                    fromCategory: spec.transferFrom,
                    toCategory: spec.category,
                    reason: spec.transferReason,
                    by: coordinators[3]._id,
                    byName: coordinators[3].name,
                    at: new Date(createdAt.getTime() + 3_600_000),
                }]
                : [],
            escalated: Boolean(spec.escalated),
            escalatedAt: spec.escalated ? new Date(now - 10 * 60_000) : null,
            feedbackRating: spec.rating ?? null,
            studentRating: spec.rating ?? null,
            createdAt,
            updatedAt: createdAt,
        });
        createdTickets.push(t);
    }

    // 8. Linked SubTasks (2 tickets with SubTasks, including 1 waitsFor dependency chain with escalated blocking SubTask)
    const tkt1001 = createdTickets[0]; // Mental & Emotional owned by Dr. Asha Rao
    const subRoot = await SubTask.create({
        ticket: tkt1001._id,
        requestedBy: coordinators[1]._id,
        category: 'Academic',
        note: 'Verify medical extension window for Ravi’s CS302 lab finals.',
        status: 'Accepted',
        consentApproved: true,
        acceptedBy: coordinators[3]._id,
        acceptedAt: new Date(now - 3600_000),
        lastActivityAt: new Date(now - 1800_000),
        isBlocking: true,
        escalated: true,
        escalatedAt: new Date(now - 300_000),
    });
    await SubTask.create({
        ticket: tkt1001._id,
        requestedBy: coordinators[1]._id,
        category: 'Financial Well-being',
        note: 'Assess lab fee deferral once Academic confirms the exam extension window.',
        status: 'Pending',
        consentApproved: true,
        waitsFor: subRoot._id,
        lastActivityAt: new Date(now - 1800_000),
    });

    const tkt1017 = createdTickets[16]; // Financial Well-being owned by Neha Finance
    await SubTask.create({
        ticket: tkt1017._id,
        requestedBy: coordinators[0]._id,
        category: 'Academic',
        note: 'Confirm attendance leave waiver during student’s family medical travel.',
        status: 'Done',
        consentApproved: true,
        acceptedBy: coordinators[8]._id,
        acceptedAt: new Date(now - 2 * 86_400_000),
        completedAt: new Date(now - 86_400_000),
        response: 'Attendance excuse noted for 4 days; instructor notified.',
    });

    // 9. Sample Interactions & Chat on TKT-1001
    await Interaction.create({
        ticket: tkt1001._id,
        coordinator: coordinators[1]._id,
        type: 'chat',
        payload: { started: true },
    });
    await Interaction.create({
        ticket: tkt1001._id,
        coordinator: coordinators[1]._id,
        type: 'meet',
        payload: {
            labId: labs[1]._id.toString(),
            labName: labs[1].name,
            location: labs[1].location,
            date: new Date(now + 86_400_000).toISOString().slice(0, 10),
            slot: labs[1].availableSlots[1],
        },
    });
    await ChatMessage.insertMany([
        { ticket: tkt1001._id, sender: 'coordinator', senderUser: coordinators[1]._id, text: 'Hi Ravi, I reviewed your request. Let us schedule a calm check-in tomorrow morning.' },
        { ticket: tkt1001._id, sender: 'student', senderUser: students[0]._id, text: 'Thank you Dr. Asha, the 10:30 AM slot at Counseling Suite 104 works well for me.' },
    ]);

    // 10. Honour Requests + Events (including STU-113 prior warning + existing events)
    const hrPending = await HonourRequest.create({
        student: students[6]._id,
        coordinator: coordinators[9]._id,
        ticket: createdTickets[9]._id,
        points: 10,
        description: 'Submitted duplicate fake test requests after orientation reminder.',
        status: 'Pending',
    });
    await HonourEvent.create({
        student: students[6]._id,
        ticket: createdTickets[9]._id,
        kind: 'penalty',
        change: -10,
        previousScore: 68,
        newScore: 58,
        reason: 'Repeated non-emergency test alerts sent during peak hours.',
        actor: admin.name,
    });
    await HonourEvent.create({
        student: students[0]._id,
        ticket: createdTickets[2]._id,
        kind: 'penalty',
        change: -6,
        previousScore: 100,
        newScore: 94,
        reason: 'Missed two scheduled follow-ups without prior notice.',
        actor: admin.name,
    });
    // STU-113 Nikhil Rao has 1 prior gentle warning (0 penalty) -> next false alert goes to HonourRequest!
    await HonourEvent.create({
        student: students[12]._id,
        kind: 'warning',
        change: 0,
        previousScore: 100,
        newScore: 100,
        reason: 'First false urgent alert gentle warning (0 points deducted): Urgent alert triggered for routine password question.',
        actor: coordinators[3].name,
    });

    // 11. ~20 historical UrgentAlert & UrgentLog outcomes across Waves 1..4 + 1 TimedOut for Impact tab
    const waveOutcomes = [
        { wave: 1, status: 'Accepted', sec: 11, stuIdx: 2, coordIdx: 1, daysAgo: 28 },
        { wave: 1, status: 'Accepted', sec: 14, stuIdx: 3, coordIdx: 2, daysAgo: 26 },
        { wave: 1, status: 'Accepted', sec: 9, stuIdx: 4, coordIdx: 0, daysAgo: 24 },
        { wave: 1, status: 'Accepted', sec: 16, stuIdx: 5, coordIdx: 1, daysAgo: 22 },
        { wave: 1, status: 'Accepted', sec: 12, stuIdx: 7, coordIdx: 3, daysAgo: 20 },
        { wave: 1, status: 'Accepted', sec: 18, stuIdx: 8, coordIdx: 2, daysAgo: 19 },
        { wave: 1, status: 'Accepted', sec: 15, stuIdx: 9, coordIdx: 0, daysAgo: 17 },
        { wave: 1, status: 'Accepted', sec: 10, stuIdx: 10, coordIdx: 6, daysAgo: 16 },
        { wave: 1, status: 'Accepted', sec: 13, stuIdx: 11, coordIdx: 5, daysAgo: 15 },
        { wave: 1, status: 'Accepted', sec: 19, stuIdx: 1, coordIdx: 7, daysAgo: 13 },
        { wave: 2, status: 'Accepted', sec: 36, stuIdx: 2, coordIdx: 6, daysAgo: 12 },
        { wave: 2, status: 'Accepted', sec: 42, stuIdx: 3, coordIdx: 8, daysAgo: 11 },
        { wave: 2, status: 'Accepted', sec: 44, stuIdx: 4, coordIdx: 9, daysAgo: 10 },
        { wave: 2, status: 'Accepted', sec: 39, stuIdx: 5, coordIdx: 5, daysAgo: 9 },
        { wave: 2, status: 'Accepted', sec: 48, stuIdx: 7, coordIdx: 7, daysAgo: 8 },
        { wave: 3, status: 'Accepted', sec: 72, stuIdx: 8, coordIdx: 9, daysAgo: 7 },
        { wave: 3, status: 'Accepted', sec: 68, stuIdx: 10, coordIdx: 8, daysAgo: 6 },
        { wave: 3, status: 'Accepted', sec: 75, stuIdx: 11, coordIdx: 4, daysAgo: 5 },
        { wave: 4, status: 'Accepted', sec: 98, stuIdx: 1, coordIdx: 1, daysAgo: 4 },
        { wave: 4, status: 'TimedOut', sec: null, stuIdx: 6, coordIdx: null, daysAgo: 3 },
    ];
    for (const w of waveOutcomes) {
        const startedAt = new Date(now - w.daysAgo * 86_400_000);
        const acceptedAt = w.sec ? new Date(startedAt.getTime() + w.sec * 1000) : null;
        const coord = w.coordIdx !== null ? coordinators[w.coordIdx] : null;
        const alertDoc = await UrgentAlert.create({
            student: students[w.stuIdx]._id,
            description: w.status === 'TimedOut' ? 'Late night panic request — all lines busy during wave window.' : 'Immediate support outreach completed.',
            phone: students[w.stuIdx].phone,
            status: w.status,
            currentWave: w.wave,
            waveStartedAt: startedAt,
            startedAt,
            acceptedBy: coord ? coord._id : null,
            acceptedAt,
            timedOutAt: w.status === 'TimedOut' ? new Date(startedAt.getTime() + 120_000) : null,
            helplineShown: true,
        });
        await UrgentLog.create({
            alert: alertDoc._id,
            wave: w.wave,
            outcome: w.status === 'TimedOut' ? 'timed_out' : 'accepted',
            acceptedBy: coord ? coord._id : null,
            responseTimeSeconds: w.sec,
            timestamp: acceptedAt || startedAt,
        });
    }

    // 12. Sample AuditLog entries
    await AuditLog.insertMany([
        {
            actor: coordinators[1]._id,
            actorName: coordinators[1].name,
            actorUserId: coordinators[1].userId,
            actorRole: 'coordinator',
            action: 'accepted',
            ticket: tkt1001._id,
            ticketCode: tkt1001.ticketId,
            details: 'Accepted TKT-1001 and verified High urgency.',
            timestamp: new Date(now - 4 * 86_400_000 + 18 * 60_000),
        },
        {
            actor: coordinators[3]._id,
            actorName: coordinators[3].name,
            actorUserId: coordinators[3].userId,
            actorRole: 'coordinator',
            action: 'transferred',
            ticket: createdTickets[5]._id,
            ticketCode: createdTickets[5].ticketId,
            details: 'Transferred TKT-1006 from Academic to Financial Well-being.',
            timestamp: new Date(now - 86_400_000),
        },
        {
            actor: admin._id,
            actorName: admin.name,
            actorUserId: admin.userId,
            actorRole: 'admin',
            action: 'escalated',
            ticket: createdTickets[3]._id,
            ticketCode: createdTickets[3].ticketId,
            details: 'Stage 1 escalation triggered for unclaimed TKT-1004; senior Physical Well-being notified.',
            timestamp: new Date(now - 600_000),
        },
    ]);

    // 13. Notifications
    await Notification.insertMany([
        { user: students[0]._id, ticketId: 'TKT-1001', message: 'Dr. Asha Rao scheduled a meeting at Counseling Suite 104 for TKT-1001.', type: 'info' },
        { user: students[12]._id, title: 'Friendly Urgent Alert Reminder', message: 'Your earlier urgent alert was reviewed as non-urgent. No points were deducted for your first notice.', type: 'warning' },
        { user: coordinators[1]._id, ticketId: 'TKT-1012', message: 'New Mental and Emotional ticket TKT-1012 (High) is waiting in All Requests.', type: 'info' },
        { user: coordinators[2]._id, ticketId: 'TKT-1004', message: 'Escalated ticket TKT-1004 has been waiting past its urgency limit.', type: 'urgent' },
        { user: admin._id, ticketId: 'TKT-1010', alertId: hrPending._id.toString(), message: 'Pending Honour Score adjustment (-10 pts) submitted by Warden Dev.', type: 'honour' },
    ]);

    if (env.DEMO_MODE) {
        console.log('\n=== StudentConnect Demo Accounts (Password: Demo@2026) ===');
        console.log(`ADMIN:       ADM-001 (${admin.email})`);
        for (const c of coordinatorSpecs) {
            console.log(`COORDINATOR: ${c.userId} | ${c.category} | ${c.seniority} (#${c.seniorityRank}) | ${c.dutyStatus} | ${c.name}`);
        }
        console.log(`STUDENTS:    STU-101 (Ravi) ... STU-113 (Nikhil - 1 prior warning)`);
        console.log('=========================================================\n');
    }
}

if (import.meta.url === `file://${process.argv[1]}`) {
    connectDatabase()
        .then(() => ensureSeeded(true))
        .then(() => {
        console.log('[StudentConnect] Database seeded successfully.');
        process.exit(0);
    })
        .catch((err) => {
        console.error('[StudentConnect] Seed failed:', err);
        process.exit(1);
    });
}
