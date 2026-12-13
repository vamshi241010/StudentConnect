/**
 * urgencyRules.js
 * ---------------
 * Transparent plain-conditional urgency & priority scoring (no AI/NLP).
 *
 * Verified Urgency rules:
 *  - Until coordinator review, effective urgency is min(claimedUrgencyLevel, 3).
 *    A student claim alone can NEVER reach level 4.
 *  - Hard safety triggers (danger keywords, safeNow === "no", or Physical Well-being
 *    with severity === "severe") set level 4 directly and SKIP the cap.
 *  - Honour Score adds only a small capped tiebreaker (max 5 points) and never slows
 *    down safety-triggered or urgent cases.
 */
import { evaluateDangerTrigger } from './crisisRules.js';
import { computeHonourTiebreaker } from './honourRules.js';

const HOW_URGENT_LEVEL = {
    'can wait': 1,
    'this week': 2,
    'in a day or two': 3,
    today: 4,
};

export function urgencyLevelLabel(level) {
    if (level >= 4)
        return 'Emergency';
    if (level === 3)
        return 'High';
    if (level === 2)
        return 'Medium';
    return 'Low';
}

export function computePriorityLabel(level, score) {
    if (level === 4 || score >= 120)
        return 'Critical';
    if (level === 3 || score >= 85)
        return 'High';
    if (level === 2 || score >= 55)
        return 'Medium';
    return 'Low';
}

export function evaluateTicketUrgency(input) {
    const { category, description, formAnswers = {}, urgencyAnswers = {}, honourScore = 100, verifiedUrgencyLevel = null, urgencyStatus = 'Unreviewed', now = new Date(), } = input;
    const howUrgentRaw = String(urgencyAnswers.howUrgent || 'this week').toLowerCase().trim();
    const safeNowRaw = String(urgencyAnswers.safeNow || 'yes').toLowerCase().trim();
    const affectingRaw = String(urgencyAnswers.affectingDailyLife || 'not much').toLowerCase().trim();
    const timeCriticalRaw = urgencyAnswers.timeCriticalDate ? String(urgencyAnswers.timeCriticalDate) : '';
    const danger = evaluateDangerTrigger({ description, safeNow: safeNowRaw });
    const reasons = [];

    let claimedLevel = HOW_URGENT_LEVEL[howUrgentRaw] ?? 2;
    if (howUrgentRaw === 'today')
        reasons.push('student asked for same-day help');
    else if (howUrgentRaw === 'in a day or two')
        reasons.push('needed within 1–2 days');
    else if (howUrgentRaw === 'this week')
        reasons.push('needed this week');
    else
        reasons.push('can wait');

    let scoreBonus = 0;
    if (affectingRaw === 'a lot') {
        claimedLevel = Math.max(claimedLevel, 3);
        scoreBonus += 15;
        reasons.push('affecting daily life a lot');
    }
    else if (affectingRaw === 'somewhat') {
        scoreBonus += 8;
        reasons.push('affecting daily life somewhat');
    }

    if (safeNowRaw === 'not sure') {
        claimedLevel = Math.max(claimedLevel, 3);
        scoreBonus += 12;
        reasons.push('safety uncertainty flagged');
    }

    if (timeCriticalRaw) {
        const dt = new Date(timeCriticalRaw);
        if (!Number.isNaN(dt.getTime())) {
            const diffHours = (dt.getTime() - now.getTime()) / 3_600_000;
            if (diffHours <= 48 && diffHours >= -12) {
                claimedLevel = Math.max(claimedLevel, 3);
                scoreBonus += 12;
                reasons.push('time-critical deadline within 48h');
            }
            else if (diffHours <= 168 && diffHours > 48) {
                scoreBonus += 5;
                reasons.push('deadline this week');
            }
        }
    }

    let hasHardPhysicalSevere = false;
    if (category === 'Physical Well-being') {
        const severity = String(formAnswers.severity || '').toLowerCase();
        const doctorToday = String(formAnswers.doctorToday || '').toLowerCase();
        if (severity === 'severe') {
            hasHardPhysicalSevere = true;
            claimedLevel = Math.max(claimedLevel, 4);
            scoreBonus += 24;
            reasons.push('severe physical symptoms (safety trigger)');
        }
        else if (doctorToday === 'yes') {
            claimedLevel = Math.max(claimedLevel, 3);
            scoreBonus += 14;
            reasons.push('needs doctor today');
        }
        else if (severity === 'moderate') {
            claimedLevel = Math.max(claimedLevel, 2);
            scoreBonus += 6;
        }
    }
    else if (category === 'Mental and Emotional') {
        const howLong = String(formAnswers.duration || '').toLowerCase();
        const affectingAreas = Array.isArray(formAnswers.affecting) ? formAnswers.affecting : [];
        if (howLong.includes('more than 2 weeks')) {
            claimedLevel = Math.max(claimedLevel, 3);
            scoreBonus += 10;
            reasons.push('persisting over 2 weeks');
        }
        if (affectingAreas.includes('Sleep') || affectingAreas.includes('Eating')) {
            scoreBonus += 8;
            reasons.push('impacting sleep or eating');
        }
    }
    else if (category === 'Social and Personal') {
        const issueType = String(formAnswers.issueType || '').toLowerCase();
        if (issueType.includes('harassment') || issueType.includes('bullying')) {
            claimedLevel = Math.max(claimedLevel, 3);
            scoreBonus += 15;
            reasons.push('harassment/bullying safety floor (min High)');
        }
    }
    else if (category === 'Financial Well-being') {
        const finType = String(formAnswers.issueType || '').toLowerCase();
        if (finType.includes('essentials')) {
            claimedLevel = Math.max(claimedLevel, 3);
            scoreBonus += 12;
            reasons.push('unable to afford essentials');
        }
    }

    const hardSafetyTrigger = danger.hasDangerFlag || hasHardPhysicalSevere;
    if (danger.hasDangerFlag) {
        claimedLevel = 4;
        scoreBonus += 50;
        reasons.unshift(danger.reason);
    }

    const boundedClaimed = Math.min(4, Math.max(1, claimedLevel));

    // Effective urgency level before vs after coordinator verification
    let effectiveLevel;
    if (verifiedUrgencyLevel && [1, 2, 3, 4].includes(Number(verifiedUrgencyLevel))) {
        effectiveLevel = Number(verifiedUrgencyLevel);
        reasons.push(`verified as ${urgencyLevelLabel(effectiveLevel)} (${urgencyStatus})`);
    }
    else if (hardSafetyTrigger) {
        effectiveLevel = 4;
    }
    else {
        effectiveLevel = Math.min(boundedClaimed, 3);
        if (boundedClaimed === 4) {
            reasons.push('capped at High until coordinator review');
        }
    }

    // Small capped Honour Score tiebreaker (0-5 pts)
    const tiebreaker = computeHonourTiebreaker(honourScore);
    const priorityScore = effectiveLevel * 30 + scoreBonus + tiebreaker;
    const priorityLabel = computePriorityLabel(effectiveLevel, priorityScore);

    return {
        claimedUrgencyLevel: boundedClaimed,
        urgencyLevel: effectiveLevel,
        priorityScore,
        priorityLabel,
        hasDangerFlag: danger.hasDangerFlag,
        hardSafetyTrigger,
        tiebreaker,
        rankReason: `${urgencyLevelLabel(effectiveLevel)} (${priorityScore} pts, +${tiebreaker} honour tiebreak): ${reasons.join(', ')}.`,
    };
}

/**
 * Recompute urgency + priority after coordinator review ("Confirm", "Raise", "Lower")
 * or check-in / escalation.
 */
export function recomputePriorityWithLevel(params) {
    const { level, baseBonus = 0, honourScore = 100, note = '', escalated = false } = params;
    const boundedLevel = Math.min(4, Math.max(1, Number(level)));
    const tiebreaker = computeHonourTiebreaker(honourScore);
    const escalationBoost = escalated ? 25 : 0;
    const priorityScore = boundedLevel * 30 + baseBonus + tiebreaker + escalationBoost;
    const priorityLabel = computePriorityLabel(boundedLevel, priorityScore);
    const parts = [];
    if (note)
        parts.push(note);
    if (escalated)
        parts.push('escalated priority');
    parts.push(`+${tiebreaker} honour tiebreak`);
    return {
        urgencyLevel: boundedLevel,
        priorityScore,
        priorityLabel,
        rankReason: `${urgencyLevelLabel(boundedLevel)} (${priorityScore} pts): ${parts.join(', ')}.`,
    };
}

/**
 * Well-being check-in rule for open Mental and Emotional tickets (> 3 days):
 *  - If rating === 1 -> trigger crisis flow + urgent alert
 *  - If rating <= 2 OR dropped by >= 2 points -> raise effective urgency by +1 (max 3 unconfirmed)
 */
export function evaluateWellBeingCheckIn(params) {
    const { currentLevel, previousRating = null, rating, hasCoordinatorVerified = false } = params;
    const dropped = previousRating !== null && previousRating - rating >= 2;
    const lowRating = rating <= 2;

    if (rating === 1) {
        return {
            startCrisisFlow: true,
            shouldRaiseUrgency: true,
            nextLevel: hasCoordinatorVerified ? 4 : Math.max(currentLevel, 3),
            notifyOwner: true,
            message: 'Thank you for telling us how you are doing. You are not alone — we are starting urgent outreach and showing support helplines now.',
        };
    }

    if (lowRating || dropped) {
        const cap = hasCoordinatorVerified ? 4 : 3;
        const nextLevel = Math.min(cap, Math.max(currentLevel, Math.min(cap, currentLevel + 1)));
        return {
            startCrisisFlow: false,
            shouldRaiseUrgency: nextLevel > currentLevel || lowRating || dropped,
            nextLevel,
            notifyOwner: true,
            message: 'Thank you for checking in. We bumped your request priority and let your coordinator know — a person will reach out to you soon.',
        };
    }

    return {
        startCrisisFlow: false,
        shouldRaiseUrgency: false,
        nextLevel: currentLevel,
        notifyOwner: false,
        message: 'Thank you for sharing your check-in. Your coordinator can see your update.',
    };
}
