import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { HonourEvent, User, WELLBEING_CATEGORIES } from '../models/index.js';
import { env } from '../config/env.js';
import { signToken } from '../middleware/auth.js';
import { getHonourTier } from '../rules/honourRules.js';
import { validatePasswordStrength } from '../rules/passwordRules.js';
import { recordAuditLog } from '../services/auditService.js';

// Sliding-window failed login rate limiter (max 6 failures per 5 minutes per IP + ID)
const failedLoginBuckets = new Map();
const RATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 6;

function isRateLimited(key) {
    const now = Date.now();
    const list = (failedLoginBuckets.get(key) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
    failedLoginBuckets.set(key, list);
    return list.length >= MAX_FAILED_ATTEMPTS;
}

function recordFailedLogin(key) {
    const now = Date.now();
    const list = (failedLoginBuckets.get(key) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
    list.push(now);
    failedLoginBuckets.set(key, list);
}

function clearFailedLogin(key) {
    failedLoginBuckets.delete(key);
}

export function serializeUser(u) {
    return {
        id: u._id.toString(),
        userId: u.userId,
        name: u.name,
        email: u.email,
        phone: u.phone || '',
        role: u.role,
        category: u.category || '',
        seniority: u.seniority || '',
        seniorityRank: u.seniorityRank ?? 999,
        dutyStatus: u.dutyStatus || 'Available',
        lastActiveAt: u.lastActiveAt || null,
        isActive: u.isActive,
        mustChangePassword: Boolean(u.mustChangePassword),
        honourScore: u.honourScore ?? 100,
        honourTier: getHonourTier(u.honourScore ?? 100),
        avatarUrl: u.avatarUrl || '',
    };
}

export async function login(req, res) {
    const rawUserId = typeof req.body?.userId === 'string' ? req.body.userId.trim().toUpperCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = typeof req.body?.role === 'string' ? req.body.role.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    if (!rawUserId || !password) {
        res.status(400).json({ error: 'Please enter both your ID and password.' });
        return;
    }
    if (!['student', 'coordinator', 'admin'].includes(role)) {
        res.status(400).json({ error: 'Please choose your role (Student, Coordinator, or Admin).' });
        return;
    }
    if (role === 'coordinator' && !WELLBEING_CATEGORIES.includes(category)) {
        res.status(400).json({ error: 'Please select your assigned well-being category.' });
        return;
    }
    const rateKey = `${req.ip || 'local'}:${rawUserId}`;
    if (isRateLimited(rateKey)) {
        res.status(429).json({
            error: 'Too many failed login attempts. Please wait a few minutes and try again.',
        });
        return;
    }
    const user = await User.findOne({ userId: rawUserId });
    if (!user || !user.isActive) {
        recordFailedLogin(rateKey);
        res.status(401).json({ error: 'Invalid ID or password.' });
        return;
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
        recordFailedLogin(rateKey);
        res.status(401).json({ error: 'Invalid ID or password.' });
        return;
    }
    if (user.role !== role) {
        recordFailedLogin(rateKey);
        res.status(403).json({ error: `This ID is not registered under the ${role} role.` });
        return;
    }
    if (role === 'coordinator' && user.category !== category) {
        recordFailedLogin(rateKey);
        res.status(403).json({ error: 'This ID is not assigned to that category.' });
        return;
    }
    clearFailedLogin(rateKey);
    user.lastActiveAt = new Date();
    await user.save();
    const token = signToken(user);
    res.json({
        token,
        user: serializeUser(user),
        demoMode: env.DEMO_MODE,
    });
}

export async function changePassword(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!currentPassword || !newPassword) {
        res.status(400).json({ error: 'Both current and new passwords are required.' });
        return;
    }
    const userDoc = await User.findById(req.user._id);
    if (!userDoc) {
        res.status(404).json({ error: 'Account not found.' });
        return;
    }
    const matchesCurrent = await bcrypt.compare(currentPassword, userDoc.passwordHash);
    if (!matchesCurrent) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
    }
    const check = validatePasswordStrength(newPassword, currentPassword);
    if (!check.valid) {
        res.status(400).json({ error: check.errors[0], errors: check.errors });
        return;
    }
    userDoc.passwordHash = await bcrypt.hash(newPassword, 10);
    userDoc.mustChangePassword = false;
    await userDoc.save();
    await recordAuditLog({
        actor: userDoc,
        action: 'password_changed',
        details: `${userDoc.name} (${userDoc.userId}) updated their password.`,
    });
    const token = signToken(userDoc);
    res.json({
        token,
        user: serializeUser(userDoc),
        message: 'Password updated successfully.',
    });
}

export async function me(req, res) {
    if (!req.user) {
        res.status(401).json({ error: 'Not authenticated.' });
        return;
    }
    res.json({
        user: serializeUser(req.user),
        demoMode: env.DEMO_MODE,
    });
}

export async function getDemoAccounts(_req, res) {
    if (!env.DEMO_MODE) {
        res.json({ demoMode: false, accounts: [] });
        return;
    }
    const [users, warnings] = await Promise.all([
        User.find({ isActive: true, mustChangePassword: false })
            .select('-passwordHash')
            .sort({ role: 1, seniorityRank: 1, name: 1 }),
        HonourEvent.find({ kind: 'warning' }).select('student'),
    ]);
    const warningMap = new Map();
    for (const w of warnings) {
        const sid = w.student.toString();
        warningMap.set(sid, (warningMap.get(sid) || 0) + 1);
    }
    res.json({
        demoMode: true,
        accounts: users.map((u) => ({
            ...serializeUser(u),
            priorWarnings: warningMap.get(u._id.toString()) || 0,
        })),
    });
}

export async function demoSwitchRole(req, res) {
    if (!env.DEMO_MODE) {
        res.status(403).json({ error: 'Role switching is disabled outside DEMO_MODE.' });
        return;
    }
    const id = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
    const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim().toUpperCase() : '';
    let user = null;
    if (id && Types.ObjectId.isValid(id)) {
        user = await User.findById(id);
    }
    else if (userId) {
        user = await User.findOne({ userId, isActive: true });
    }
    if (!user || !user.isActive) {
        res.status(404).json({ error: 'Demo account not found.' });
        return;
    }
    const token = signToken(user);
    res.json({
        token,
        user: serializeUser(user),
        demoMode: true,
    });
}
