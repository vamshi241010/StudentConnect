import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
export function signToken(user) {
    return jwt.sign({
        id: user._id.toString(),
        userId: user.userId,
        role: user.role,
        category: user.category || '',
    }, env.JWT_SECRET, { expiresIn: '24h' });
}
export async function requireAuth(req, res, next) {
    try {
        const authHeader = req.headers.authorization || '';
        if (!authHeader.startsWith('Bearer ')) {
            res.status(401).json({ error: 'Authentication required.' });
            return;
        }
        const token = authHeader.slice(7).trim();
        const decoded = jwt.verify(token, env.JWT_SECRET);
        if (!decoded || typeof decoded.id !== 'string') {
            res.status(401).json({ error: 'Invalid authentication token.' });
            return;
        }
        const user = await User.findById(decoded.id).select('-passwordHash');
        if (!user || !user.isActive) {
            res.status(401).json({ error: 'Account not found or inactive.' });
            return;
        }
        req.user = user;
        next();
    }
    catch {
        res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
}
export function requirePasswordReady(req, res, next) {
    if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
    }
    if (req.user.mustChangePassword) {
        res.status(403).json({
            error: 'You must change your temporary password before continuing.',
            mustChangePassword: true,
        });
        return;
    }
    next();
}
export function requireRole(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            res.status(401).json({ error: 'Authentication required.' });
            return;
        }
        if (!allowedRoles.includes(req.user.role)) {
            res.status(403).json({ error: 'You do not have permission to access this resource.' });
            return;
        }
        next();
    };
}
