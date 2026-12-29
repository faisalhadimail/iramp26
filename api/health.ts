import { IRAMAP_BASE } from '../lib/iramap.ts';
import { sendJson, type ServerlessReq, type ServerlessRes } from '../lib/http.ts';

export default async function handler(_req: ServerlessReq, res: ServerlessRes) {
  sendJson(res, 200, { ok: true, source: IRAMAP_BASE });
}
