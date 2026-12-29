import { reverseGeocodeCoords } from '../lib/iramap.js';
import { getQueryParam, sendJson, type ServerlessReq, type ServerlessRes } from '../lib/http.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  try {
    const lat = Number(getQueryParam(req, 'lat'));
    const lng = Number(getQueryParam(req, 'lng'));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      sendJson(res, 400, { ok: false, error: 'Koordinat tidak valid.' });
      return;
    }
    const result = await reverseGeocodeCoords(lat, lng);
    sendJson(res, result.status, result.data);
  } catch {
    sendJson(res, 200, { ok: true, address: '' });
  }
}
