import { readJsonBody, sendJson, type ServerlessReq, type ServerlessRes } from '../../lib/http.js';
import { submitWaLog } from '../../lib/iraRegister.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  try {
    const body = await readJsonBody<{
      message?: string;
      raw_register?: Record<string, unknown>;
    }>(req);
    const result = await submitWaLog(body);
    sendJson(res, result.status, result.data);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Gagal menyimpan pendaftaran ke server.';
    sendJson(res, 502, { ok: false, message });
  }
}
