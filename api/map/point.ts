import { checkMapPoint } from '../../lib/iramap.ts';
import { getQueryParam, sendJson, type ServerlessReq, type ServerlessRes } from '../../lib/http.ts';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  try {
    const latNum = Number(getQueryParam(req, 'lat').trim());
    const lngNum = Number(getQueryParam(req, 'lng').trim());
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      sendJson(res, 400, { ok: false, error: 'Koordinat latitude dan longitude tidak valid.' });
      return;
    }
    const result = await checkMapPoint(latNum, lngNum);
    sendJson(res, result.status, result.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memeriksa coverage koordinat';
    sendJson(res, 502, { ok: false, error: message });
  }
}
