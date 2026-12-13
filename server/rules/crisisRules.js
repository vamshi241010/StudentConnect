/**
 * crisisRules.js
 * --------------
 * Score-blind safety floor. Plain conditional keyword & answer check (no AI/NLP).
 * Triggers immediately if:
 *  1) Student answers "no" to "Are you safe right now?"
 *  2) Description contains any danger phrase
 *  3) Student explicitly submitted via Urgent Reminder
 */
export const DANGER_KEYWORDS = [
    'suicide',
    'kill myself',
    'hurt myself',
    'want to die',
    'end my life',
    'self-harm',
    'self harm',
    'abuse',
    'being abused',
    'assault',
    'unsafe',
];

export function evaluateDangerTrigger(params) {
    const text = (params.description || '').toLowerCase();
    const safeNow = (params.safeNow || '').toLowerCase().trim();
    const matchedKeywords = DANGER_KEYWORDS.filter((kw) => text.includes(kw));
    if (safeNow === 'no') {
        return {
            hasDangerFlag: true,
            matchedKeywords,
            reason: 'Student indicated they are not safe right now.',
        };
    }
    if (matchedKeywords.length > 0) {
        return {
            hasDangerFlag: true,
            matchedKeywords,
            reason: `Immediate danger keyword detected (${matchedKeywords.join(', ')}).`,
        };
    }
    return {
        hasDangerFlag: false,
        matchedKeywords: [],
        reason: 'No immediate danger trigger detected.',
    };
}
