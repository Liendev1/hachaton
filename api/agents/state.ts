import { toByteAgentResponse } from '../_lib/simulation.js';
import { extractBearerToken, getRunByApiKey, setCorsHeaders } from '../_lib/store.js';

export default async function handler(req: any, res: any) {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed. Use GET /api/agents/state.' });
  }

  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Missing Authorization: Bearer <apiKey> header.' });
  }

  try {
    // Lectura pura sin efectos secundarios (Requisitos1.txt §5)
    const run = await getRunByApiKey(token);
    if (!run) {
      return res.status(401).json({ error: 'Invalid or expired apiKey.' });
    }
    return res.status(200).json(toByteAgentResponse(run));
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to load state.',
    });
  }
}
