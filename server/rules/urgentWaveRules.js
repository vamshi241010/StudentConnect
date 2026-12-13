/**
 * urgentWaveRules.js
 * ------------------
 * Deterministic ringing-wave rules for Urgent Reminders:
 *  - Wave 1 (1st pass): skip "Off duty"; ring top `waveSize` Available/Busy coordinators (Available prioritised, then seniorityRank).
 *  - Waves 2 & 3 (after 1st pass): skip "Off duty" AND skip "Busy" coordinators; ring next `waveSize` Available coordinators.
 *  - Wave 4 (everyone): ring ALL active coordinators, INCLUDING "Off duty" and "Busy", because nothing else worked.
 *  - Coordinators who pressed "Busy, pass" are skipped in subsequent waves of that alert.
 */
export function selectWaveCoordinators(params) {
    const { coordinators, wave, passedIds = [], waveSize = 5 } = params;
    const passedSet = new Set(passedIds);
    const size = Math.max(1, Number(waveSize || 5));

    const eligible = coordinators.filter((c) => {
        if (!c.isActive || passedSet.has(c.id))
            return false;
        const duty = c.dutyStatus || 'Available';
        if (wave === 1) {
            return duty !== 'Off duty';
        }
        if (wave === 2 || wave === 3) {
            // Skip Off duty AND Busy after the first pass
            return duty === 'Available';
        }
        // Wave 4 rings all active coordinators (including Off duty and Busy)
        return true;
    });

    const sorted = eligible.sort((a, b) => {
        // In Wave 1, prioritise Available ahead of Busy before seniorityRank
        if (wave === 1) {
            const aAvail = (a.dutyStatus || 'Available') === 'Available' ? 0 : 1;
            const bAvail = (b.dutyStatus || 'Available') === 'Available' ? 0 : 1;
            if (aAvail !== bAvail)
                return aAvail - bAvail;
        }
        if (a.seniorityRank !== b.seniorityRank) {
            return a.seniorityRank - b.seniorityRank;
        }
        if (a.seniority !== b.seniority) {
            return a.seniority === 'senior' ? -1 : 1;
        }
        return a.id.localeCompare(b.id);
    });

    if (wave === 1)
        return sorted.slice(0, size).map((c) => c.id);
    if (wave === 2) {
        const batch = sorted.slice(size, size * 2);
        return (batch.length > 0 ? batch : sorted.slice(0, size)).map((c) => c.id);
    }
    if (wave === 3) {
        const batch = sorted.slice(size * 2, size * 3);
        return (batch.length > 0 ? batch : sorted).map((c) => c.id);
    }
    return sorted.map((c) => c.id);
}

export function evaluateWaveTransition(params) {
    const { startedAt, waveStartedAt, currentWave, now, waveSeconds, timeoutSeconds } = params;
    const totalElapsedMs = now.getTime() - startedAt.getTime();
    if (totalElapsedMs >= timeoutSeconds * 1000) {
        return { timedOut: true, nextWave: currentWave, waveChanged: false };
    }
    const waveElapsedMs = now.getTime() - waveStartedAt.getTime();
    if (currentWave < 4 && waveElapsedMs >= waveSeconds * 1000) {
        const nextWave = Math.min(4, currentWave + 1);
        return { timedOut: false, nextWave, waveChanged: true };
    }
    return { timedOut: false, nextWave: currentWave, waveChanged: false };
}
