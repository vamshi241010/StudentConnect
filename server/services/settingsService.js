import { SystemSettings } from '../models/index.js';
import { env } from '../config/env.js';

export async function getSystemSettings() {
    let doc = await SystemSettings.findOne({ key: 'global' });
    if (!doc) {
        doc = await SystemSettings.create({
            key: 'global',
            waveSize: 5,
            waveSeconds: 30,
            timeoutSeconds: 300,
            demoWaveSeconds: env.URGENT_WAVE_SECONDS || 10,
            demoTimeoutSeconds: env.URGENT_TIMEOUT_SECONDS || 35,
            escalationLevel4Minutes: 2,
            escalationLevel3Minutes: 10,
            escalationLevel2Minutes: 60,
            escalationLevel1Minutes: 240,
            subTaskIdleMinutes: 15,
            acceptedIdleMinutes: 30,
            stage2Multiplier: 2,
        });
    }
    return doc;
}

export function getEffectiveUrgentTimers(settings) {
    if (env.DEMO_MODE) {
        return {
            waveSize: settings?.waveSize || 5,
            waveSeconds: settings?.demoWaveSeconds || env.URGENT_WAVE_SECONDS || 10,
            timeoutSeconds: settings?.demoTimeoutSeconds || env.URGENT_TIMEOUT_SECONDS || 35,
        };
    }
    return {
        waveSize: settings?.waveSize || 5,
        waveSeconds: settings?.waveSeconds || 30,
        timeoutSeconds: settings?.timeoutSeconds || 300,
    };
}
