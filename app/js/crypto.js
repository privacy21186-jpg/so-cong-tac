// Mã hóa dữ liệu bằng WebCrypto: PBKDF2-SHA256 (310.000 vòng) -> AES-GCM 256 bit
// Không lưu mật khẩu; chỉ lưu salt và một "mẫu kiểm tra" đã mã hóa để xác minh mật khẩu.
const enc = new TextEncoder();
const dec = new TextDecoder();
export const PBKDF2_ITER = 310000;

export const b64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
export const unb64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));

export const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

export async function deriveKey(password, saltB64, iterations = PBKDF2_ITER) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: unb64(saltB64), iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptJSON(key, obj) {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
  return { iv: b64(iv), ct: b64(ct) };
}

export async function decryptJSON(key, box) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct));
  return JSON.parse(dec.decode(pt));
}

/** Tạo cấu hình mã hóa mới từ mật khẩu */
export async function createCryptoConfig(password) {
  const salt = b64(randomBytes(16));
  const key = await deriveKey(password, salt);
  const check = await encryptJSON(key, { ok: 'so-cong-tac' });
  return { config: { salt, iterations: PBKDF2_ITER, check, createdAt: new Date().toISOString() }, key };
}

/** Xác minh mật khẩu, trả về khóa nếu đúng, null nếu sai */
export async function unlockWith(password, config) {
  try {
    const key = await deriveKey(password, config.salt, config.iterations);
    const v = await decryptJSON(key, config.check);
    return v && v.ok === 'so-cong-tac' ? key : null;
  } catch {
    return null;
  }
}

/** Mã hóa một gói (sao lưu/đồng bộ) bằng mật khẩu riêng, kèm salt trong gói */
export async function sealWithPassword(password, obj) {
  const salt = b64(randomBytes(16));
  const key = await deriveKey(password, salt);
  const box = await encryptJSON(key, obj);
  return { encrypted: true, alg: 'AES-GCM-256/PBKDF2-SHA256', iterations: PBKDF2_ITER, salt, ...box };
}
export async function openWithPassword(password, sealed) {
  const key = await deriveKey(password, sealed.salt, sealed.iterations || PBKDF2_ITER);
  return decryptJSON(key, sealed);
}

export async function sha256(text) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
