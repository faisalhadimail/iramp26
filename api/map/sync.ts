import { syncMapData } from '../../lib/iramap.js';
import { sendJson, type ServerlessReq, type ServerlessRes } from '../../lib/http.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method && req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }
  try {
    const result = await syncMapData();
    sendJson(res, result.status, result.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal sinkronisasi data IRAMap';
    sendJson(res, 502, { ok: false, error: message });
  }
}
