export type ServerlessReq = AsyncIterable<string | Uint8Array> & {
  url?: string;
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
};

export type ServerlessRes = {
  statusCode: number;
  setHeader: (name: string, value: string | string[]) => unknown;
  end: (chunk?: unknown) => unknown;
  status?: (code: number) => ServerlessRes;
  json?: (body: unknown) => void;
};

export function getQueryParam(req: ServerlessReq, key: string): string {
  if (req.query && key in req.query) {
    const val = req.query[key];
    return Array.isArray(val) ? String(val[0] ?? '') : String(val ?? '');
  }
  const url = new URL(req.url || '/', 'http://localhost');
  return url.searchParams.get(key) ?? '';
}

export async function readJsonBody<T = Record<string, unknown>>(req: ServerlessReq): Promise<T> {
  if (req.body && typeof req.body === 'object') {
    return req.body as T;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as T;
  }
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let totalLength = 0;
  for await (const chunk of req) {
    const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
    chunks.push(bytes);
    totalLength += bytes.byteLength;
  }
  if (totalLength === 0) return {} as T;
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const raw = new TextDecoder('utf-8').decode(merged).trim();
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

export function sendJson(res: ServerlessRes, statusCode: number, body: unknown): void {
  const statusFn = res.status;
  if (typeof statusFn === 'function') {
    const nextRes = statusFn.call(res, statusCode);
    if (typeof nextRes?.json === 'function') {
      nextRes.json(body);
      return;
    }
  }
  if (typeof res.json === 'function') {
    res.statusCode = statusCode;
    res.json(body);
    return;
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}
