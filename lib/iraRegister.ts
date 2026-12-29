export const IRA_WEB_BASE = 'https://internetrakyat.id';
export const IRA_API_KEY = '280999!FTTH';
export const LOCKED_REFERRAL_CODE = 'sira_xnqs2dvu';

export interface UpstreamResult<T = unknown> {
  status: number;
  data: T;
}

const DEFAULT_HEADERS = {
  Accept: 'application/json, text/plain, */*',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Origin: IRA_WEB_BASE,
  Referer: `${IRA_WEB_BASE}/?referral_code=${LOCKED_REFERRAL_CODE}`,
};

export async function getRegisterPackages(): Promise<UpstreamResult> {
  const res = await fetch(`${IRA_WEB_BASE}/api/app/package/register`, {
    headers: {
      ...DEFAULT_HEADERS,
      'x-api-key': IRA_API_KEY,
    },
  });
  const json = (await res.json()) as { data?: unknown };
  return {
    status: res.ok ? 200 : res.status,
    data: { ok: res.ok, data: json?.data ?? [] },
  };
}

export async function getSettingValue(key: string): Promise<UpstreamResult> {
  const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeKey) {
    return { status: 400, data: { ok: false, error: 'Parameter key tidak valid.' } };
  }
  const res = await fetch(`${IRA_WEB_BASE}/api/app/setting/${encodeURIComponent(safeKey)}`, {
    headers: {
      ...DEFAULT_HEADERS,
      'x-api-key': IRA_API_KEY,
    },
  });
  const json = (await res.json()) as { data?: unknown };
  return {
    status: res.ok ? 200 : res.status,
    data: { ok: res.ok, data: json?.data ?? null },
  };
}

export async function getRegions(level: string, parentId?: string): Promise<UpstreamResult> {
  let path = '';
  const query = new URLSearchParams();

  switch (level) {
    case 'province':
      path = '/api/app/location/province';
      break;
    case 'city':
      if (!parentId) return { status: 400, data: { ok: false, error: 'province_id wajib diisi.' } };
      path = '/api/app/location/city';
      query.set('province_id', parentId);
      break;
    case 'district':
      if (!parentId) return { status: 400, data: { ok: false, error: 'city_id wajib diisi.' } };
      path = '/api/app/location/district';
      query.set('city_id', parentId);
      break;
    case 'sub_district':
    case 'sub-district':
      if (!parentId) return { status: 400, data: { ok: false, error: 'district_id wajib diisi.' } };
      path = '/api/app/location/sub-district';
      query.set('district_id', parentId);
      break;
    case 'postal_code':
    case 'postal-code':
      if (!parentId) {
        return { status: 400, data: { ok: false, error: 'sub_district_id wajib diisi.' } };
      }
      path = '/api/app/location/postal-code';
      query.set('sub_district_id', parentId);
      break;
    default:
      return { status: 400, data: { ok: false, error: 'Level wilayah tidak dikenal.' } };
  }

  const qs = query.toString();
  const url = `${IRA_WEB_BASE}${path}${qs ? `?${qs}` : ''}`;
  const res = await fetch(url, {
    headers: {
      ...DEFAULT_HEADERS,
      'x-api-key': IRA_API_KEY,
    },
  });
  const json = (await res.json()) as { data?: unknown };
  return {
    status: res.ok ? 200 : res.status,
    data: { ok: res.ok, data: Array.isArray(json?.data) ? json.data : [] },
  };
}

export async function autocompleteLocation(body: {
  query?: string;
  region?: Record<string, string>;
}): Promise<UpstreamResult> {
  const queryText = String(body?.query || '').trim();
  if (queryText.length < 5) {
    return {
      status: 400,
      data: { ok: false, message: 'Tulis alamat lengkap minimal 5 huruf atau angka.' },
    };
  }

  const res = await fetch(`${IRA_WEB_BASE}/api/location/autocomplete`, {
    method: 'POST',
    headers: {
      ...DEFAULT_HEADERS,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: queryText,
      ...(body.region ? { region: body.region } : {}),
    }),
  });
  const json = (await res.json()) as { data?: unknown; message?: string };
  if (!res.ok) {
    return {
      status: res.status,
      data: {
        ok: false,
        message: json?.message || 'Gagal mendapatkan rekomendasi alamat.',
      },
    };
  }
  return {
    status: 200,
    data: { ok: true, data: json?.data ?? json },
  };
}

function enforceReferralInMessage(message: string): string {
  const lines = String(message || '').split('\n');
  const referralLine = `Kode Referral: ${LOCKED_REFERRAL_CODE}`;
  let replaced = false;

  const updated = lines.map((line) => {
    if (/^Kode Referral\s*:/i.test(line.trim())) {
      replaced = true;
      return referralLine;
    }
    return line;
  });

  if (!replaced) {
    const voucherIdx = updated.findIndex((l) => /^Kode Voucher\s*:/i.test(l.trim()));
    if (voucherIdx >= 0) {
      updated.splice(voucherIdx, 0, referralLine);
    } else {
      const detailIdx = updated.findIndex((l) => /^Detail Alamat\s*:/i.test(l.trim()));
      if (detailIdx >= 0) {
        updated.splice(detailIdx + 1, 0, referralLine);
      } else {
        updated.push(referralLine);
      }
    }
  }

  return updated.join('\n').trimEnd();
}

export async function submitWaLog(body: {
  message?: string;
  raw_register?: Record<string, unknown>;
}): Promise<UpstreamResult> {
  const rawMessage = String(body?.message || '').trim();
  const rawRegister = body?.raw_register && typeof body.raw_register === 'object' ? body.raw_register : {};

  if (!rawMessage) {
    return {
      status: 400,
      data: { ok: false, message: 'Data pesan pendaftaran wajib diisi.' },
    };
  }

  const lockedMessage = enforceReferralInMessage(rawMessage);
  const lockedRegister = {
    ...rawRegister,
    referral_code: LOCKED_REFERRAL_CODE,
  };

  const res = await fetch(`${IRA_WEB_BASE}/api-wa-log/api/wa-log`, {
    method: 'POST',
    headers: {
      ...DEFAULT_HEADERS,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: lockedMessage,
      raw_register: lockedRegister,
    }),
  });

  let json: Record<string, unknown> = {};
  try {
    json = (await res.json()) as Record<string, unknown>;
  } catch {
    json = {};
  }

  if (!res.ok) {
    return {
      status: res.status,
      data: {
        ok: false,
        message:
          (typeof json?.message === 'string' && json.message) ||
          (typeof json?.error === 'string' && json.error) ||
          'Data pendaftaran belum berhasil disimpan. Silakan coba lagi.',
      },
    };
  }

  return {
    status: 200,
    data: {
      ok: true,
      message: lockedMessage,
      referral_code: LOCKED_REFERRAL_CODE,
      data: json,
    },
  };
}
