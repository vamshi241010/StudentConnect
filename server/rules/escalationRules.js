/**
 * escalationRules.js
 * ------------------
 * Deterministic plain-conditional rules for slow-ticket escalation and SubTask
 * dependency blocking resolution (no AI).
 */

export const DEFAULT_ESCALATION_LIMITS_MINUTES = {
    4: 2,    // Level 4 (Emergency): 2 minutes
    3: 10,   // Level 3 (High): 10 minutes
    2: 60,   // Level 2 (Medium): 1 hour
    1: 240,  // Level 1 (Low): 4 hours
};

/**
 * Given a ticket's effective urgency level and configurable Admin limits,
 * evaluates whether Stage 1 (category seniors) or Stage 2 (admin + all seniors)
 * escalation thresholds have been reached.
 */
export function evaluatePendingTicketEscalation(params) {
    const { createdAt, urgencyLevel, now = new Date(), limits = DEFAULT_ESCALATION_LIMITS_MINUTES, alreadyEscalated = false, alreadyStage2 = false, stage2Multiplier = 2 } = params;
    const limitMinutes = Number(limits[urgencyLevel] ?? DEFAULT_ESCALATION_LIMITS_MINUTES[urgencyLevel] ?? 60);
    const elapsedMs = now.getTime() - new Date(createdAt).getTime();
    const limit1Ms = Math.max(0.5, limitMinutes) * 60_000;
    const limit2Ms = limit1Ms * Math.max(1.5, Number(stage2Multiplier || 2));

    const triggerStage1 = !alreadyEscalated && elapsedMs >= limit1Ms;
    const triggerStage2 = !alreadyStage2 && elapsedMs >= limit2Ms;

    return {
        limitMinutes,
        elapsedMinutes: Math.round((elapsedMs / 60_000) * 10) / 10,
        triggerStage1,
        triggerStage2,
    };
}

/**
 * Dependency rule: given all SubTasks on a ticket and one late SubTask,
 * walks any `waitsFor` references to locate the root unfinished SubTask
 * that is actually blocking progress.
 * Only that blocking SubTask should be highlighted and escalated — not every SubTask.
 */
export function findBlockingSubTask(subTasks, lateSubTaskId) {
    const map = new Map();
    for (const st of subTasks) {
        map.set(String(st._id || st.id), st);
    }
    const visited = new Set();
    let current = map.get(String(lateSubTaskId)) || null;
    while (current && current.waitsFor) {
        const depId = String(current.waitsFor._id || current.waitsFor);
        if (visited.has(depId))
            break;
        visited.add(depId);
        const dep = map.get(depId);
        if (!dep || dep.status === 'Done' || dep.status === 'Declined') {
            break;
        }
        current = dep;
    }
    return current;
}
