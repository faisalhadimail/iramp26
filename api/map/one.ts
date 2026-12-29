import { getMapBoundaryOne } from '../../lib/iramap.ts';
import { getQueryParam, sendJson, type ServerlessReq, type ServerlessRes } from '../../lib/http.ts';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  try {
    const id = getQueryParam(req, 'id').trim();
    if (!id) {
      sendJson(res, 400, { ok: false, error: 'Parameter id wajib diisi.' });
      return;
    }
    const result = await getMapBoundaryOne(id);
    sendJson(res, result.status, result.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mengambil detail boundary';
    sendJson(res, 502, { ok: false, error: message });
  }
}
