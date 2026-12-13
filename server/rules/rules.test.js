import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDangerTrigger } from './crisisRules.js';
import { evaluateTicketUrgency, evaluateWellBeingCheckIn, recomputePriorityWithLevel } from './urgencyRules.js';
import { compareTicketsForQueue } from './priorityRules.js';
import { computeHonourDecrease, computeHonourTiebreaker, evaluateFalseAlertAction, evaluatePenaltyProtection, getHonourTier } from './honourRules.js';
import { evaluateWaveTransition, selectWaveCoordinators } from './urgentWaveRules.js';
import { evaluatePendingTicketEscalation, findBlockingSubTask } from './escalationRules.js';
import { generateTemporaryPassword, validatePasswordStrength } from './passwordRules.js';

test('crisisRules: triggers on danger keywords (incl assault/unsafe) or safeNow = No', () => {
    const kw = evaluateDangerTrigger({ description: 'Sometimes I want to die after exams', safeNow: 'yes' });
    assert.equal(kw.hasDangerFlag, true);
    assert.ok(kw.matchedKeywords.includes('want to die'));

    const assault = evaluateDangerTrigger({ description: 'I faced assault near hostel', safeNow: 'yes' });
    assert.equal(assault.hasDangerFlag, true);
    assert.ok(assault.matchedKeywords.includes('assault'));

    const unsafe = evaluateDangerTrigger({ description: 'I feel stressed', safeNow: 'No' });
    assert.equal(unsafe.hasDangerFlag, true);

    const safe = evaluateDangerTrigger({ description: 'Need help with course deadlines', safeNow: 'Yes' });
    assert.equal(safe.hasDangerFlag, false);
});

test('urgencyRules: caps unreviewed claim at 3 unless hard safety trigger, and allows verified 4', () => {
    // Student claims "today" (raw 4) without safety trigger -> capped at 3 until coordinator reviews
    const claimedToday = evaluateTicketUrgency({
        category: 'Academic',
        description: 'Missed assignment deadline',
        formAnswers: { issueType: 'Project or deadline problem' },
        urgencyAnswers: { howUrgent: 'today', safeNow: 'yes', affectingDailyLife: 'somewhat' },
    });
    assert.equal(claimedToday.claimedUrgencyLevel, 4);
    assert.equal(claimedToday.urgencyLevel, 3);
    assert.equal(claimedToday.hardSafetyTrigger, false);

    // Physical Well-being severe symptom -> hard safety trigger skips cap -> level 4 directly
    const severePhysical = evaluateTicketUrgency({
        category: 'Physical Well-being',
        description: 'High fever and fainting',
        formAnswers: { severity: 'severe', doctorToday: 'yes' },
        urgencyAnswers: { howUrgent: 'this week', safeNow: 'yes', affectingDailyLife: 'a lot' },
    });
    assert.equal(severePhysical.urgencyLevel, 4);
    assert.equal(severePhysical.hardSafetyTrigger, true);
    assert.equal(severePhysical.priorityLabel, 'Critical');

    // Coordinator lowers verified urgency to High (3) or Medium (2)
    const lowered = recomputePriorityWithLevel({ level: 2, honourScore: 95, note: 'Adjusted after review' });
    assert.equal(lowered.urgencyLevel, 2);
    assert.equal(lowered.priorityLabel, 'Medium');
});

test('urgencyRules: well-being check-in rating <= 2 raises urgency (max 3 unconfirmed), rating 1 starts crisis', () => {
    const rating2 = evaluateWellBeingCheckIn({ currentLevel: 2, previousRating: 4, rating: 2, hasCoordinatorVerified: false });
    assert.equal(rating2.startCrisisFlow, false);
    assert.equal(rating2.shouldRaiseUrgency, true);
    assert.equal(rating2.nextLevel, 3);

    const rating1 = evaluateWellBeingCheckIn({ currentLevel: 2, previousRating: 3, rating: 1, hasCoordinatorVerified: false });
    assert.equal(rating1.startCrisisFlow, true);
    assert.equal(rating1.notifyOwner, true);
});

test('priorityRules: pinned emergency tickets sit above all others, then urgency -> priorityScore -> oldest', () => {
    const now = new Date('2026-12-11T10:00:00Z');
    const earlier = new Date('2026-12-11T09:00:00Z');
    const list = [
        { id: 'older-med', isEmergencyPinned: false, urgencyLevel: 2, priorityScore: 70, createdAt: earlier },
        { id: 'newer-high', isEmergencyPinned: false, urgencyLevel: 3, priorityScore: 95, createdAt: now },
        { id: 'pinned', isEmergencyPinned: true, urgencyLevel: 4, priorityScore: 1000, createdAt: now },
        { id: 'older-high', isEmergencyPinned: false, urgencyLevel: 3, priorityScore: 95, createdAt: earlier },
    ];
    list.sort(compareTicketsForQueue);
    assert.deepEqual(list.map((i) => i.id), ['pinned', 'older-high', 'newer-high', 'older-med']);
});

test('honourRules: fair policy, 10-pt cap, 5-pt tiebreaker, first false alert warning only, protected categories', () => {
    assert.equal(getHonourTier(59), 'Starter');
    assert.equal(getHonourTier(60), 'Good');
    assert.equal(getHonourTier(90), 'Excellent');

    assert.equal(computeHonourTiebreaker(100), 5);
    assert.equal(computeHonourTiebreaker(0), 0);
    assert.equal(computeHonourTiebreaker(60), 3);

    // 1st false alert -> warning_only
    const first = evaluateFalseAlertAction({ priorWarningCount: 0, ticket: { category: 'Academic', urgencyAnswers: { safeNow: 'yes' } } });
    assert.equal(first.action, 'warning_only');

    // 2nd false alert -> allow_honour_request
    const second = evaluateFalseAlertAction({ priorWarningCount: 1, ticket: { category: 'Academic', urgencyAnswers: { safeNow: 'yes' } } });
    assert.equal(second.action, 'allow_honour_request');

    // Protected tickets: safeNow = no, Physical severe, Mental sleep/eating
    assert.equal(evaluatePenaltyProtection({ ticket: { urgencyAnswers: { safeNow: 'no' }, description: 'Need help' } }).blocked, true);
    assert.equal(evaluatePenaltyProtection({ ticket: { category: 'Physical Well-being', formAnswers: { severity: 'severe' }, description: 'Pain' } }).blocked, true);
    assert.equal(evaluatePenaltyProtection({ ticket: { category: 'Mental and Emotional', formAnswers: { affecting: ['Sleep'] }, description: 'Cant sleep' } }).blocked, true);

    // Max decrease cap is 10 points
    const capped = computeHonourDecrease({ currentScore: 95, points: 25, hasDangerFlag: false });
    assert.equal(capped.allowed, true);
    assert.equal(capped.appliedDelta, -10);
    assert.equal(capped.newScore, 85);
});

test('urgentWaveRules: waves 1-3 skip Off duty (and Busy after wave 1); wave 4 rings everyone', () => {
    const coordinators = [
        { id: 'C1', seniority: 'senior', seniorityRank: 1, isActive: true, dutyStatus: 'Off duty' },
        { id: 'C2', seniority: 'senior', seniorityRank: 2, isActive: true, dutyStatus: 'Busy' },
        { id: 'C3', seniority: 'senior', seniorityRank: 3, isActive: true, dutyStatus: 'Available' },
        { id: 'C4', seniority: 'senior', seniorityRank: 4, isActive: true, dutyStatus: 'Available' },
        { id: 'C5', seniority: 'junior', seniorityRank: 5, isActive: true, dutyStatus: 'Available' },
    ];
    // Wave 1 skips Off duty (C1), prioritises Available (C3, C4, C5) then Busy (C2)
    const wave1 = selectWaveCoordinators({ coordinators, wave: 1, passedIds: [], waveSize: 5 });
    assert.equal(wave1.includes('C1'), false);
    assert.equal(wave1.includes('C2'), true);

    // Wave 2 skips BOTH Off duty (C1) and Busy (C2)
    const wave2 = selectWaveCoordinators({ coordinators, wave: 2, passedIds: ['C3'], waveSize: 5 });
    assert.equal(wave2.includes('C1'), false);
    assert.equal(wave2.includes('C2'), false);
    assert.deepEqual(wave2, ['C4', 'C5']);

    // Wave 4 rings everyone active (including C1 Off duty & C2 Busy), skipping only passedIds
    const wave4 = selectWaveCoordinators({ coordinators, wave: 4, passedIds: ['C3'], waveSize: 5 });
    assert.equal(wave4.includes('C1'), true);
    assert.equal(wave4.includes('C2'), true);
    assert.equal(wave4.includes('C3'), false);

    const t0 = new Date('2026-12-11T10:00:00Z');
    const t15 = new Date('2026-12-11T10:00:15Z');
    const step = evaluateWaveTransition({
        startedAt: t0,
        waveStartedAt: t0,
        currentWave: 1,
        now: t15,
        waveSeconds: 10,
        timeoutSeconds: 35,
    });
    assert.equal(step.timedOut, false);
    assert.equal(step.waveChanged, true);
    assert.equal(step.nextWave, 2);
});

test('escalationRules: pending escalation thresholds and SubTask waitsFor blocker detection', () => {
    const createdAt = new Date('2026-12-11T10:00:00Z');
    const after3Min = new Date('2026-12-11T10:03:00Z');
    const after5Min = new Date('2026-12-11T10:05:00Z');

    const s1 = evaluatePendingTicketEscalation({ createdAt, urgencyLevel: 4, now: after3Min });
    assert.equal(s1.triggerStage1, true);
    assert.equal(s1.triggerStage2, false);

    const s2 = evaluatePendingTicketEscalation({ createdAt, urgencyLevel: 4, now: after5Min, alreadyEscalated: true });
    assert.equal(s2.triggerStage1, false);
    assert.equal(s2.triggerStage2, true);

    const blocker = findBlockingSubTask([
        { _id: 'subA', status: 'Pending', waitsFor: null },
        { _id: 'subB', status: 'Pending', waitsFor: 'subA' },
    ], 'subB');
    assert.equal(blocker?._id, 'subA');
});

test('passwordRules: enforces strength and generates compliant temporary passwords', () => {
    assert.equal(validatePasswordStrength('weak').valid, false);
    const temp = generateTemporaryPassword();
    assert.equal(validatePasswordStrength(temp).valid, true);
    assert.equal(validatePasswordStrength(temp, temp).valid, false);
});
