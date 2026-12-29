import { getMapStatus } from '../../lib/iramap.ts';
import { sendJson, type ServerlessReq, type ServerlessRes } from '../../lib/http.ts';

export default async function handler(_req: ServerlessReq, res: ServerlessRes) {
  try {
    const result = await getMapStatus();
    sendJson(res, result.status, result.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal terhubung ke IRAMap';
    sendJson(res, 502, { ok: false, error: message });
  }
}
