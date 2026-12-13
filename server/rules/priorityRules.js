/**
 * priorityRules.js
 * ----------------
 * Orders Pending tickets in a Coordinator's "All Requests" table:
 *  1. Pinned emergency fallback tickets (from urgent timeout) always sit at top
 *  2. Escalated tickets are boosted ahead of same-level unescalated items via priorityScore
 *  3. Higher urgencyLevel (4 -> 1)
 *  4. Higher priorityScore (includes capped 0-5 honour tiebreaker)
 *  5. Oldest createdAt first
 */
export function compareTicketsForQueue(a, b) {
    const aPin = Boolean(a.isEmergencyPinned);
    const bPin = Boolean(b.isEmergencyPinned);
    if (aPin !== bPin)
        return aPin ? -1 : 1;
    if (a.urgencyLevel !== b.urgencyLevel) {
        return b.urgencyLevel - a.urgencyLevel;
    }
    if (a.priorityScore !== b.priorityScore) {
        return b.priorityScore - a.priorityScore;
    }
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
}
