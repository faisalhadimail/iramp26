import { readJsonBody, sendJson, type ServerlessReq, type ServerlessRes } from '../../lib/http.js';
import { autocompleteLocation } from '../../lib/iraRegister.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  try {
    const body = await readJsonBody<{ query?: string; region?: Record<string, string> }>(req);
    const result = await autocompleteLocation(body);
    sendJson(res, result.status, result.data);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Gagal mendapatkan rekomendasi alamat.';
    sendJson(res, 502, { ok: false, message });
  }
}
