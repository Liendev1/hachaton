import { toSpectatorPayload } from './_lib/simulation.js';
import { getRunById, getStorageMode, setCorsHeaders } from './_lib/store.js';

export default async function handler(req: any, res: any) {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed. Use GET /api/watch?runId=...' });
  }

  const runId = typeof req.query?.runId === 'string' ? req.query.runId.trim() : '';
  if (!runId) {
    return res.status(400).json({ error: 'Missing runId query parameter.' });
  }

  try {
    const run = await getRunById(runId);
    if (!run) {
      return res.status(404).json({
        error: `Run "${runId}" not found.`,
        storageMode: getStorageMode(),
      });
    }

    return res.status(200).json({
      ...toSpectatorPayload(run),
      storageMode: getStorageMode(),
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to load spectator stream.',
    });
  }
}
