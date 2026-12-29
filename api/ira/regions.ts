import { getQueryParam, sendJson, type ServerlessReq, type ServerlessRes } from '../../lib/http.js';
import { getRegions } from '../../lib/iraRegister.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  try {
    const level = getQueryParam(req, 'level').trim();
    const parentId = getQueryParam(req, 'parentId').trim();
    const result = await getRegions(level, parentId);
    sendJson(res, result.status, result.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memuat wilayah.';
    sendJson(res, 502, { ok: false, error: message });
  }
}
