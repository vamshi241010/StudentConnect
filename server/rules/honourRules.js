/**
 * honourRules.js
 * --------------
 * Fair Honour Score Policy (plain conditionals, no AI):
 *
 * 1. A student is NEVER penalised for asking for help in good faith.
 * 2. FIRST false alert: no penalty. Issue a gentle warning notification stored
 *    as a warning event (change = 0), not a score decrease.
 * 3. From the SECOND confirmed false alert onward, a penalty is possible ONLY
 *    through the HonourRequest flow (coordinator description + admin approval).
 *    Each decrease is capped at 10 points.
 * 4. NEVER allow a penalty on any ticket or alert where:
 *    - the student answered "no" ("not safe") to safeNow
 *    - a danger keyword was detected (suicide, kill myself, hurt myself, want to die,
 *      abuse, assault, unsafe, etc.)
 *    - the category is "Physical Well-being" with severity "severe"
 *    - the category is "Mental and Emotional" with Sleep or Eating selected in affecting
 * 5. A wrong category choice, corrected urgency level, or transferred ticket is
 *    NEVER counted against the student.
 * 6. The Honour Score affects ONE thing: a small capped tiebreaker (0 to 5 points)
 *    in queue priorityScore. It never blocks features and never lowers access to help.
 */
import { evaluateDangerTrigger } from './crisisRules.js';

export const MAX_HONOUR_PENALTY_POINTS = 10;
export const MAX_HONOUR_TIEBREAKER_POINTS = 5;

export function getHonourTier(score) {
    if (score >= 90)
        return 'Excellent';
    if (score >= 60)
        return 'Good';
    return 'Starter';
}

/**
 * Returns a 0..5 point queue tiebreaker from the student's Honour Score.
 * Never slows down or blocks crisis/emergency cases.
 */
export function computeHonourTiebreaker(honourScore) {
    const safeScore = Math.min(100, Math.max(0, Number(honourScore ?? 100)));
    return Math.min(MAX_HONOUR_TIEBREAKER_POINTS, Math.max(0, Math.round((safeScore / 100) * MAX_HONOUR_TIEBREAKER_POINTS)));
}

/**
 * Checks whether a ticket or alert is permanently protected against any honour penalty.
 */
export function evaluatePenaltyProtection(params) {
    const ticket = params?.ticket || null;
    const alert = params?.alert || null;

    if (alert?.hasDangerFlag) {
        return {
            blocked: true,
            reason: 'Safety rule: alerts with an active danger trigger can never receive a penalty.',
        };
    }

    if (!ticket) {
        return { blocked: false, reason: '' };
    }

    if (ticket.hasDangerFlag) {
        return {
            blocked: true,
            reason: 'Safety rule: tickets with an active danger flag can never receive a penalty.',
        };
    }

    const safeNow = String(ticket.urgencyAnswers?.safeNow || '').toLowerCase().trim();
    if (safeNow === 'no') {
        return {
            blocked: true,
            reason: 'Safety rule: students who answered "not safe" can never be penalised.',
        };
    }

    // Re-check danger keywords defensively against stored description
    const dangerCheck = evaluateDangerTrigger({
        description: ticket.description || '',
        safeNow,
    });
    if (dangerCheck.hasDangerFlag) {
        return {
            blocked: true,
            reason: 'Safety rule: danger keywords detected in this ticket protect it from any penalty.',
        };
    }

    if (ticket.category === 'Physical Well-being') {
        const severity = String(ticket.formAnswers?.severity || '').toLowerCase().trim();
        if (severity === 'severe') {
            return {
                blocked: true,
                reason: 'Safety rule: Physical Well-being tickets marked "severe" can never receive a penalty.',
            };
        }
    }

    if (ticket.category === 'Mental and Emotional') {
        const affecting = Array.isArray(ticket.formAnswers?.affecting)
            ? ticket.formAnswers.affecting.map((a) => String(a).toLowerCase())
            : [];
        if (affecting.includes('sleep') || affecting.includes('eating')) {
            return {
                blocked: true,
                reason: 'Safety rule: Mental and Emotional tickets affecting sleep or eating can never receive a penalty.',
            };
        }
    }

    return { blocked: false, reason: '' };
}

/**
 * Determines whether a false urgent alert triggers a gentle warning (1st time)
 * or is eligible for an Admin-reviewed HonourRequest (2nd+ time).
 */
export function evaluateFalseAlertAction(params) {
    const { priorWarningCount = 0, ticket = null, alert = null } = params;
    const protection = evaluatePenaltyProtection({ ticket, alert });
    if (protection.blocked) {
        return {
            action: 'blocked',
            reason: protection.reason,
        };
    }
    if (priorWarningCount < 1) {
        return {
            action: 'warning_only',
            reason: 'First false alert policy: send a gentle educational warning only with zero point penalty.',
        };
    }
    return {
        action: 'allow_honour_request',
        reason: 'Second or later false alert: coordinator may submit an HonourRequest (max 10 pts) for Admin approval.',
    };
}

export function computeHonourDecrease(params) {
    const { currentScore, points, hasDangerFlag, ticket = null, alert = null } = params;
    if (hasDangerFlag) {
        return {
            allowed: false,
            newScore: currentScore,
            appliedDelta: 0,
            message: 'Safety rule: students with an active danger flag can never be penalised.',
        };
    }
    const protection = evaluatePenaltyProtection({ ticket, alert });
    if (protection.blocked) {
        return {
            allowed: false,
            newScore: currentScore,
            appliedDelta: 0,
            message: protection.reason,
        };
    }
    const clampedPoints = Math.min(MAX_HONOUR_PENALTY_POINTS, Math.max(1, Math.round(points)));
    const newScore = Math.max(0, currentScore - clampedPoints);
    const appliedDelta = newScore - currentScore; // negative or 0
    return {
        allowed: true,
        newScore,
        appliedDelta,
        message: `Approved decrease of ${Math.abs(appliedDelta)} points (${currentScore} → ${newScore}).`,
    };
}
