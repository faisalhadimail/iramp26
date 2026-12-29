import { getQueryParam, sendJson, type ServerlessReq, type ServerlessRes } from '../../lib/http.js';
import { getSettingValue } from '../../lib/iraRegister.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  try {
    const key = getQueryParam(req, 'key').trim();
    const result = await getSettingValue(key);
    sendJson(res, result.status, result.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mengambil pengaturan.';
    sendJson(res, 502, { ok: false, error: message });
  }
}
