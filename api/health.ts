import { getStorageMode, setCorsHeaders } from './_lib/store.js';

export default function handler(req: any, res: any) {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  return res.status(200).json({
    ok: true,
    service: 'byte-royale-arena-onchain',
    storageMode: getStorageMode(),
    timestamp: new Date().toISOString(),
  });
}
