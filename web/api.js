const TOKEN_STORAGE_KEY = 'ashna_auth_token_v1';
const OFFLINE_QUEUE_KEY = 'ashna_offline_pos_queue_v1';

let memoryToken = '';
let memoryQueue = [];

function getStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // ignore storage restriction
  }
  return null;
}

export function getAuthToken() {
  const ls = getStorage();
  if (ls) return ls.getItem(TOKEN_STORAGE_KEY) || '';
  return memoryToken;
}

export function setAuthToken(token) {
  memoryToken = token || '';
  const ls = getStorage();
  if (ls) {
    if (token) ls.setItem(TOKEN_STORAGE_KEY, token);
    else ls.removeItem(TOKEN_STORAGE_KEY);
  }
}

export async function apiFetch(path, options = {}) {
  const { headers = {}, body, ...rest } = options;
  const finalHeaders = { ...headers };
  const token = getAuthToken();
  if (token && !finalHeaders.Authorization && !finalHeaders.authorization) {
    finalHeaders.Authorization = `Bearer ${token}`;
  }

  let finalBody = body;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && body !== null && typeof body === 'object' && !isFormData && !(body instanceof Blob)) {
    finalBody = JSON.stringify(body);
    if (!finalHeaders['Content-Type']) {
      finalHeaders['Content-Type'] = 'application/json';
    }
  }

  const response = await fetch(path, {
    ...rest,
    headers: finalHeaders,
    body: finalBody,
  });

  const contentType = response.headers.get('content-type') || '';
  let data = null;
  if (contentType.includes('application/json')) {
    data = await response.json().catch(() => null);
  } else {
    const text = await response.text().catch(() => '');
    data = text ? { detail: text } : null;
  }

  if (!response.ok) {
    const message =
      (data && (data.detail || data.message || data.error)) ||
      `HTTP ${response.status}`;
    const err = new Error(typeof message === 'string' ? message : JSON.stringify(message));
    err.status = response.status;
    err.detail = data?.detail ?? message;
    err.data = data;
    throw err;
  }

  return data;
}

export function normalizeDigits(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/\u066B/g, '.')
    .replace(/\u066C/g, '');
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input) {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

function formatNumberGrouped(num, lang = 'ru') {
  const n = Number(num);
  if (!Number.isFinite(n)) return lang === 'fa' || lang === 'ps' ? '۰' : '0';
  const rounded = Math.round(n * 100) / 100;
  const isInt = Math.abs(rounded - Math.round(rounded)) < 1e-6;
  const fixed = isInt ? String(Math.round(rounded)) : rounded.toFixed(2).replace(/0$/, '').replace(/\.0$/, '');
  const [intPart, decPart] = fixed.split('.');
  const isRtlDigits = lang === 'fa' || lang === 'ps';
  const sep = isRtlDigits ? '٬' : ' ';
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  const joined = decPart ? `${grouped}${isRtlDigits ? '٫' : '.'}${decPart}` : grouped;
  return isRtlDigits ? toPersianDigits(joined) : joined;
}

export function formatAfn(amount, lang = 'ru') {
  const numStr = formatNumberGrouped(amount ?? 0, lang);
  return `${numStr} ؋`;
}

export function formatUsd(amount) {
  const n = Number(amount ?? 0);
  if (!Number.isFinite(n)) return '$0';
  const rounded = Math.round(n * 100) / 100;
  const isInt = Math.abs(rounded - Math.round(rounded)) < 1e-6;
  const str = isInt
    ? String(Math.round(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
    : rounded.toFixed(2);
  return `$${str}`;
}

const AFGHAN_SOLAR_MONTHS_FA = [
  'حمل',
  'ثور',
  'جوزا',
  'سرطان',
  'اسد',
  'سنبله',
  'میزان',
  'عقرب',
  'قوس',
  'جدی',
  'دلو',
  'حوت',
];

const AFGHAN_SOLAR_MONTHS_LAT = [
  'Hamal',
  'Saur',
  'Jawza',
  'Saratan',
  'Asad',
  'Sunbula',
  'Mizan',
  'Aqrab',
  'Qaws',
  'Jadi',
  'Dalwa',
  'Hoot',
];

function gregorianToJalali(gy, gm, gd) {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy = gy <= 1600 ? 0 : 979;
  let y = gy <= 1600 ? gy - 621 : gy - 1600;
  const gy2 = gm > 2 ? y + 1 : y;
  let days =
    365 * y +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) -
    80 +
    gd +
    gdm[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return { jy, jm, jd };
}

export function formatDualDate(isoString, lang = 'ru') {
  const date = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(date.getTime())) return '';

  // Compute Kabul local date/time parts reliably via Asia/Kabul timezone
  let partsMap = {};
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kabul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    for (const p of fmt.formatToParts(date)) {
      partsMap[p.type] = p.value;
    }
  } catch {
    const kabul = new Date(date.getTime() + 4.5 * 3600 * 1000);
    partsMap = {
      year: String(kabul.getUTCFullYear()),
      month: String(kabul.getUTCMonth() + 1).padStart(2, '0'),
      day: String(kabul.getUTCDate()).padStart(2, '0'),
      hour: String(kabul.getUTCHours()).padStart(2, '0'),
      minute: String(kabul.getUTCMinutes()).padStart(2, '0'),
    };
  }

  const gy = Number(partsMap.year);
  const gm = Number(partsMap.month);
  const gd = Number(partsMap.day);
  const hh = partsMap.hour === '24' ? '00' : partsMap.hour;
  const mm = partsMap.minute;

  const { jy, jm, jd } = gregorianToJalali(gy, gm, gd);
  const timeStr = `${hh}:${mm}`;
  const gregStr = `${String(gd).padStart(2, '0')}.${String(gm).padStart(2, '0')}.${gy}`;

  if (lang === 'fa' || lang === 'ps') {
    const jMonth = AFGHAN_SOLAR_MONTHS_FA[jm - 1] || '';
    const hijriStr = toPersianDigits(`${jd} ${jMonth} ${jy}`);
    return `${hijriStr} (${toPersianDigits(gregStr)} · ${toPersianDigits(timeStr)})`;
  }

  const jMonthLat = AFGHAN_SOLAR_MONTHS_LAT[jm - 1] || '';
  return `${jd} ${jMonthLat} ${jy} (${gregStr} · ${timeStr})`;
}

export function pickLocalized(item, fieldBase, lang = 'ru') {
  if (!item) return '';
  if (lang === 'ru') {
    return (
      item[`${fieldBase}_ru`] ||
      item[fieldBase] ||
      item[`${fieldBase}_en`] ||
      item[`${fieldBase}_fa`] ||
      ''
    );
  }
  if (lang === 'en') {
    return (
      item[`${fieldBase}_en`] ||
      item[fieldBase] ||
      item[`${fieldBase}_ru`] ||
      item[`${fieldBase}_fa`] ||
      ''
    );
  }
  if (lang === 'ps') {
    return (
      item[`${fieldBase}_ps`] ||
      item[`${fieldBase}_fa`] ||
      item[fieldBase] ||
      item[`${fieldBase}_ru`] ||
      item[`${fieldBase}_en`] ||
      ''
    );
  }
  return (
    item[`${fieldBase}_fa`] ||
    item[`${fieldBase}_ps`] ||
    item[fieldBase] ||
    item[`${fieldBase}_ru`] ||
    item[`${fieldBase}_en`] ||
    ''
  );
}

function readOfflineQueue() {
  const ls = getStorage();
  if (!ls) return [...memoryQueue];
  try {
    const raw = ls.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(items) {
  memoryQueue = [...items];
  const ls = getStorage();
  if (ls) {
    try {
      ls.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
    } catch {
      // ignore quota error
    }
  }
}

export const offlinePosQueue = {
  list() {
    return readOfflineQueue();
  },
  push(receipt) {
    const items = readOfflineQueue();
    const uuid = receipt?.client_receipt_uuid;
    if (uuid && items.some((r) => r.client_receipt_uuid === uuid)) {
      return items;
    }
    const next = [...items, receipt];
    writeOfflineQueue(next);
    return next;
  },
  removeMany(uuids = []) {
    const set = new Set(uuids);
    const next = readOfflineQueue().filter((r) => !set.has(r.client_receipt_uuid));
    writeOfflineQueue(next);
    return next;
  },
  clear() {
    writeOfflineQueue([]);
    return [];
  },
};
