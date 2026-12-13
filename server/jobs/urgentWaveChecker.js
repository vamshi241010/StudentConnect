import cron from 'node-cron';
import { processUrgentWaves } from '../services/urgentNotifier.js';
let started = false;
export function startUrgentWaveChecker() {
    if (started)
        return;
    started = true;
    // Check every 5 seconds per Urgent Reminder specification
    cron.schedule('*/5 * * * * *', async () => {
        try {
            await processUrgentWaves();
        }
        catch (err) {
            console.error('[StudentConnect] Urgent wave checker error:', err);
        }
    });
}
