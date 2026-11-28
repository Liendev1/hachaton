import { createInitialRun, toByteAgentResponse } from '../_lib/simulation.js';
import { generateCredentials, parseJsonBody, saveRun, setCorsHeaders } from '../_lib/store.js';

export default async function handler(req: any, res: any) {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST /api/agents/deploy.' });
  }

  try {
    const body = parseJsonBody(req);
    const agentName = typeof body.agentName === 'string' && body.agentName.trim()
      ? body.agentName.trim()
      : 'Byte-Player';

    const { runId, apiKey } = generateCredentials();
    const run = createInitialRun(runId, agentName);
    await saveRun(run, apiKey);

    return res.status(200).json({
      apiKey,
      runId,
      ...toByteAgentResponse(run),
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to deploy match.',
    });
  }
}
