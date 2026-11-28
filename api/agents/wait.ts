import { applyWaitAction, toByteAgentResponse } from '../_lib/simulation.js';
import { extractBearerToken, getRunByApiKey, saveRun, setCorsHeaders } from '../_lib/store.js';

export default async function handler(req: any, res: any) {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST /api/agents/wait.' });
  }

  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing Authorization: Bearer <apiKey> header.' });
  }

  try {
    const run = await getRunByApiKey(token);
    if (!run) {
      return res.status(401).json({ error: 'Invalid or expired apiKey.' });
    }

    const result = applyWaitAction(run);
    if ('error' in result) {
      return res.status(result.statusCode).json({
        ok: false,
        error: result.error,
        ...toByteAgentResponse(run),
      });
    }

    await saveRun(run);
    return res.status(200).json({
      ok: true,
      ...toByteAgentResponse(run),
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to advance turn.',
    });
  }
}
