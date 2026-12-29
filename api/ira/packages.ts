import { sendJson, type ServerlessReq, type ServerlessRes } from '../../lib/http.js';
import { getRegisterPackages } from '../../lib/iraRegister.js';

export default async function handler(_req: ServerlessReq, res: ServerlessRes) {
  try {
    const result = await getRegisterPackages();
    sendJson(res, result.status, result.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memuat paket.';
    sendJson(res, 502, { ok: false, error: message });
  }
}
