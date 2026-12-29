import { getMapFeatures } from '../../lib/iramap.ts';
import { getQueryParam, sendJson, type ServerlessReq, type ServerlessRes } from '../../lib/http.ts';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  try {
    const bbox = getQueryParam(req, 'bbox');
    const zoom = getQueryParam(req, 'zoom') || '10';
    if (!bbox) {
      sendJson(res, 400, { ok: false, error: 'Parameter bbox wajib diisi.' });
      return;
    }
    const result = await getMapFeatures(bbox, zoom);
    sendJson(res, result.status, result.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memuat poligon area';
    sendJson(res, 502, { ok: false, error: message });
  }
}
