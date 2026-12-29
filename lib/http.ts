import type { IncomingMessage, ServerResponse } from 'node:http';

export type ServerlessReq = IncomingMessage & {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
};

export type ServerlessRes = ServerResponse & {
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
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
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
