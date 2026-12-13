import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { env } from './env.js';
let memoryServer = null;
let isConnected = false;
let connectPromise = null;
async function startEmbeddedAndConnect() {
    if (!memoryServer) {
        memoryServer = await MongoMemoryServer.create();
        console.log('[DB] Started embedded MongoDB instance');
    }
    const memUri = memoryServer.getUri();
    await mongoose.connect(memUri);
    isConnected = true;
    console.log('[DB] Mongoose connected (embedded)');
}
/**
 * Connects Mongoose to MongoDB.
 * Uses process.env.MONGODB_URI when reachable; otherwise automatically falls back
 * to an in-process MongoDB instance via mongodb-memory-server so the app runs
 * out-of-the-box without requiring a local mongod service on 127.0.0.1:27017.
 */
export async function connectDatabase() {
    if (isConnected && mongoose.connection.readyState === 1) {
        return;
    }
    if (connectPromise) {
        return connectPromise;
    }
    connectPromise = (async () => {
        const uri = env.MONGODB_URI.trim();
        if (uri) {
            try {
                console.log('[DB] Connecting to configured MONGODB_URI');
                await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });
                isConnected = true;
                console.log('[DB] Mongoose connected');
                return;
            }
            catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                console.warn(`[DB] Configured MONGODB_URI unreachable (${msg}). Falling back to embedded MongoDB instance.`);
                await mongoose.disconnect().catch(() => { });
            }
        }
        await startEmbeddedAndConnect();
    })().finally(() => {
        connectPromise = null;
    });
    return connectPromise;
}
export async function disconnectDatabase() {
    await mongoose.disconnect();
    if (memoryServer) {
        await memoryServer.stop();
        memoryServer = null;
    }
    isConnected = false;
    connectPromise = null;
}
