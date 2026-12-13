let sharedAudioCtx = null;
let silentUnlocked = false;

export function getSharedAudioContext() {
    if (typeof window === 'undefined')
        return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx)
        return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
        sharedAudioCtx = new AudioCtx();
        silentUnlocked = false;
    }
    return sharedAudioCtx;
}

export async function unlockUrgentAudio() {
    try {
        const ctx = getSharedAudioContext();
        if (!ctx)
            return false;
        if (ctx.state === 'suspended') {
            await ctx.resume();
        }
        if (!silentUnlocked && ctx.state === 'running') {
            // Play a 1-sample silent buffer so Chromium/Safari permanently mark audio unlocked
            const buffer = ctx.createBuffer(1, 1, 22050);
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(ctx.destination);
            source.start(0);
            silentUnlocked = true;
        }
        return ctx.state === 'running';
    }
    catch {
        return false;
    }
}

export function registerCoordinatorAudioUnlock() {
    if (typeof window === 'undefined')
        return () => { };
    const handleGesture = () => {
        unlockUrgentAudio().catch(() => { });
    };
    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });
    window.addEventListener('touchstart', handleGesture, { passive: true });
    return () => {
        window.removeEventListener('pointerdown', handleGesture);
        window.removeEventListener('keydown', handleGesture);
        window.removeEventListener('touchstart', handleGesture);
    };
}

/**
 * Plays a loud, punchy 3-pulse urgent siren/alarm beep for incoming coordinator alerts.
 * Uses a DynamicsCompressorNode so multiple layered harmonics stay maximally loud without clipping.
 * Returns 'running' if played immediately, or 'suspended' if browser autoplay blocked audio until a tap.
 */
export async function playBigUrgentBeep() {
    try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate([280, 100, 280, 100, 420]);
        }
        const ctx = getSharedAudioContext();
        if (!ctx)
            return 'unsupported';
        if (ctx.state === 'suspended') {
            try {
                await ctx.resume();
            }
            catch {
                return 'suspended';
            }
        }
        if (ctx.state !== 'running') {
            return 'suspended';
        }

        const now = ctx.currentTime;
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-12, now);
        compressor.knee.setValueAtTime(10, now);
        compressor.ratio.setValueAtTime(8, now);
        compressor.attack.setValueAtTime(0.002, now);
        compressor.release.setValueAtTime(0.15, now);

        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.9, now);

        compressor.connect(masterGain);
        masterGain.connect(ctx.destination);

        // 3 urgent rising pulses: BEEP - BEEP - BEEEEP
        const pulses = [
            { offset: 0.0, duration: 0.16, mainHz: 880, overtoneHz: 1318.5, bodyHz: 440 },
            { offset: 0.22, duration: 0.16, mainHz: 987.77, overtoneHz: 1480, bodyHz: 493.88 },
            { offset: 0.44, duration: 0.30, mainHz: 1046.5, overtoneHz: 1567.98, bodyHz: 523.25 },
        ];

        for (const pulse of pulses) {
            const start = now + pulse.offset;
            const end = start + pulse.duration;
            const env = ctx.createGain();
            env.gain.setValueAtTime(0.001, start);
            env.gain.linearRampToValueAtTime(0.75, start + 0.015);
            env.gain.setValueAtTime(0.72, Math.max(start + 0.02, end - 0.035));
            env.gain.exponentialRampToValueAtTime(0.0001, end);
            env.connect(compressor);

            const mainOsc = ctx.createOscillator();
            mainOsc.type = 'sawtooth';
            mainOsc.frequency.setValueAtTime(pulse.mainHz, start);

            const overtoneOsc = ctx.createOscillator();
            overtoneOsc.type = 'square';
            overtoneOsc.frequency.setValueAtTime(pulse.overtoneHz, start);

            const overtoneGain = ctx.createGain();
            overtoneGain.gain.setValueAtTime(0.35, start);

            const bodyOsc = ctx.createOscillator();
            bodyOsc.type = 'triangle';
            bodyOsc.frequency.setValueAtTime(pulse.bodyHz, start);

            const bodyGain = ctx.createGain();
            bodyGain.gain.setValueAtTime(0.65, start);

            mainOsc.connect(env);
            overtoneOsc.connect(overtoneGain);
            overtoneGain.connect(env);
            bodyOsc.connect(bodyGain);
            bodyGain.connect(env);

            mainOsc.start(start);
            overtoneOsc.start(start);
            bodyOsc.start(start);

            mainOsc.stop(end + 0.02);
            overtoneOsc.stop(end + 0.02);
            bodyOsc.stop(end + 0.02);
        }

        return 'running';
    }
    catch {
        return 'error';
    }
}
