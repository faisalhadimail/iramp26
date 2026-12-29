import { resolveGoogleMapsUrl } from '../lib/iramap.js';
import { getQueryParam, sendJson, type ServerlessReq, type ServerlessRes } from '../lib/http.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  try {
    const url = getQueryParam(req, 'url').trim();
    if (!url) {
      sendJson(res, 400, { ok: false, error: 'Parameter url wajib diisi.' });
      return;
    }
    const result = await resolveGoogleMapsUrl(url);
    sendJson(res, result.status, result.data);
  } catch {
    sendJson(res, 502, {
      ok: false,
      error: 'Gagal membaca link Google Maps. Silakan salin koordinatnya langsung.',
    });
  }
}
