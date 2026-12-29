import { getMapStatus } from '../../lib/iramap.js';
import { sendJson, type ServerlessReq, type ServerlessRes } from '../../lib/http.js';

export default async function handler(_req: ServerlessReq, res: ServerlessRes) {
  try {
    const result = await getMapStatus();
    sendJson(res, result.status, result.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal terhubung ke IRAMap';
    sendJson(res, 502, { ok: false, error: message });
  }
}
