import { IRAMAP_BASE } from '../lib/iramap.js';
import { sendJson, type ServerlessReq, type ServerlessRes } from '../lib/http.js';

export default async function handler(_req: ServerlessReq, res: ServerlessRes) {
  sendJson(res, 200, { ok: true, source: IRAMAP_BASE });
}
