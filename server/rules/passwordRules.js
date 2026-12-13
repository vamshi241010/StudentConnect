/**
 * passwordRules.js
 * ----------------
 * Plain conditional password strength checks & temporary password generator.
 */
import crypto from 'node:crypto';
export function validatePasswordStrength(password, currentPassword) {
    const errors = [];
    if (!password || password.length < 8) {
        errors.push('Password must be at least 8 characters long.');
    }
    if (!/[A-Z]/.test(password)) {
        errors.push('Include at least one uppercase letter (A-Z).');
    }
    if (!/[a-z]/.test(password)) {
        errors.push('Include at least one lowercase letter (a-z).');
    }
    if (!/[0-9]/.test(password)) {
        errors.push('Include at least one number (0-9).');
    }
    if (!/[^A-Za-z0-9]/.test(password)) {
        errors.push('Include at least one special character (e.g. ! @ # $).');
    }
    if (currentPassword && password === currentPassword) {
        errors.push('New password must be different from your temporary password.');
    }
    return {
        valid: errors.length === 0,
        errors,
    };
}
export function generateTemporaryPassword() {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnpqrstuvwxyz';
    const digits = '23456789';
    const specials = '@#$%!&*';
    const all = upper + lower + digits + specials;
    const chars = [
        upper[crypto.randomInt(upper.length)],
        lower[crypto.randomInt(lower.length)],
        digits[crypto.randomInt(digits.length)],
        specials[crypto.randomInt(specials.length)],
    ];
    while (chars.length < 10) {
        chars.push(all[crypto.randomInt(all.length)]);
    }
    // Deterministic Fisher-Yates using crypto.randomInt
    for (let i = chars.length - 1; i > 0; i -= 1) {
        const j = crypto.randomInt(i + 1);
        const tmp = chars[i];
        chars[i] = chars[j];
        chars[j] = tmp;
    }
    return chars.join('');
}
