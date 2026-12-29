import { searchMapBoundaries } from '../../lib/iramap.js';
import { getQueryParam, sendJson, type ServerlessReq, type ServerlessRes } from '../../lib/http.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  try {
    const q = getQueryParam(req, 'q').trim();
    if (!q) {
      sendJson(res, 200, { ok: true, results: [] });
      return;
    }
    const result = await searchMapBoundaries(q);
    sendJson(res, result.status, result.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mencari boundary';
    sendJson(res, 502, { ok: false, error: message });
  }
}
