import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import type { PersistedRun } from './simulation.js';

const TMP_FILE = '/tmp/byte_royale_runs.json';
const TTL_SECONDS = 60 * 60 * 24; // 24 horas

interface MemoryStore {
  runs: Record<string, PersistedRun>;
  keyToRunId: Record<string, string>;
}

const g = globalThis as unknown as { __byteRoyaleStore?: MemoryStore };
if (!g.__byteRoyaleStore) {
  g.__byteRoyaleStore = { runs: {}, keyToRunId: {} };
}

function getRedisConfig(): { url: string; token: string } | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    process.env.STORAGE_KV_REST_API_URL ||
    process.env.STORAGE_REST_API_URL ||
    '';
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    process.env.STORAGE_KV_REST_API_TOKEN ||
    process.env.STORAGE_REST_API_TOKEN ||
    '';

  if (url && token) {
    return { url: url.replace(/\/$/, ''), token };
  }

  for (const [key, val] of Object.entries(process.env)) {
    if (key.endsWith('_REST_API_URL') && val) {
      const tokenKey = key.replace(/_REST_API_URL$/, '_REST_API_TOKEN');
      const matchedToken = process.env[tokenKey];
      if (matchedToken) {
        return { url: val.replace(/\/$/, ''), token: matchedToken };
      }
    }
  }
  return null;
}

export function getStorageMode(): 'redis' | 'memory-tmp' {
  return getRedisConfig() ? 'redis' : 'memory-tmp';
}

async function redisCommand<T = unknown>(args: (string | number)[]): Promise<T | null> {
  const cfg = getRedisConfig();
  if (!cfg) return null;

  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });

  if (!res.ok) {
    throw new Error(`Redis REST error: ${res.status}`);
  }
  const data = (await res.json()) as { result?: T; error?: string };
  if (data.error) {
    throw new Error(`Redis command error: ${data.error}`);
  }
  return data.result ?? null;
}

async function readTmpStore(): Promise<MemoryStore> {
  try {
    const raw = await fs.readFile(TMP_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as MemoryStore;
    if (parsed && parsed.runs && parsed.keyToRunId) {
      g.__byteRoyaleStore = parsed;
      return parsed;
    }
  } catch {
    // Archivo aún no existe en /tmp
  }
  return g.__byteRoyaleStore!;
}

async function writeTmpStore(store: MemoryStore): Promise<void> {
  g.__byteRoyaleStore = store;
  try {
    await fs.writeFile(TMP_FILE, JSON.stringify(store), 'utf-8');
  } catch {
    // Ignorar en entornos sin /tmp escribible
  }
}

export function generateCredentials(): { runId: string; apiKey: string } {
  const runId = `run_${crypto.randomBytes(6).toString('hex')}`;
  const apiKey = `br_${crypto.randomBytes(16).toString('hex')}`;
  return { runId, apiKey };
}

export async function saveRun(run: PersistedRun, apiKey?: string): Promise<void> {
  const redis = getRedisConfig();
  if (redis) {
    await redisCommand(['SET', `br:run:${run.runId}`, JSON.stringify(run), 'EX', TTL_SECONDS]);
    if (apiKey) {
      await redisCommand(['SET', `br:key:${apiKey}`, run.runId, 'EX', TTL_SECONDS]);
    }
    return;
  }

  const store = await readTmpStore();
  store.runs[run.runId] = run;
  if (apiKey) {
    store.keyToRunId[apiKey] = run.runId;
  }
  await writeTmpStore(store);
}

export async function getRunById(runId: string): Promise<PersistedRun | null> {
  const redis = getRedisConfig();
  if (redis) {
    const raw = await redisCommand<string>(['GET', `br:run:${runId}`]);
    return raw ? (JSON.parse(raw) as PersistedRun) : null;
  }

  const store = await readTmpStore();
  return store.runs[runId] ?? null;
}

export async function getRunByApiKey(apiKey: string): Promise<PersistedRun | null> {
  const redis = getRedisConfig();
  if (redis) {
    const runId = await redisCommand<string>(['GET', `br:key:${apiKey}`]);
    if (!runId) return null;
    return getRunById(runId);
  }

  const store = await readTmpStore();
  const runId = store.keyToRunId[apiKey];
  if (!runId) return null;
  return store.runs[runId] ?? null;
}

export function setCorsHeaders(res: any): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

export function extractBearerToken(req: any): string | null {
  const raw = req.headers?.authorization || req.headers?.Authorization;
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function parseJsonBody(req: any): Record<string, unknown> {
  if (!req.body) return {};
  if (typeof req.body === 'object') return req.body as Record<string, unknown>;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}
