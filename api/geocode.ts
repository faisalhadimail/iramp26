import { searchAddressGeocode } from '../lib/iramap.js';
import { getQueryParam, sendJson, type ServerlessReq, type ServerlessRes } from '../lib/http.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  try {
    const q = getQueryParam(req, 'q').trim();
    if (q.length < 3) {
      sendJson(res, 200, { ok: true, results: [] });
      return;
    }
    const result = await searchAddressGeocode(q);
    sendJson(res, result.status, result.data);
  } catch {
    sendJson(res, 502, { ok: false, error: 'Gagal mencari alamat.' });
  }
}
