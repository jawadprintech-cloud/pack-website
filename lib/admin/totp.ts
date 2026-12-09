// Two-step login: 6-digit codes from an authenticator app (TOTP, RFC 6238: SHA-1, 6 digits, 30 seconds).
// On when PL_ADMIN_TOTP_SECRET (base32, 16+ characters) is set. Lost phone: remove that variable in Vercel and redeploy.
import { createHmac, timingSafeEqual } from "node:crypto";

const STEP = 30;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function totpSecret(): Buffer | null {
  const raw = (process.env.PL_ADMIN_TOTP_SECRET || "").replace(/[\s=-]/g, "").toUpperCase();
  if (!raw) return null;
  let bits = "";
  for (const ch of raw) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new Error("PL_ADMIN_TOTP_SECRET is not valid base32");
    bits += v.toString(2).padStart(5, "0");
  }
  const bytes = bits.match(/.{8}/g)?.map((b) => parseInt(b, 2)) ?? [];
  if (bytes.length < 10) throw new Error("PL_ADMIN_TOTP_SECRET is too short (16+ base32 characters)");
  return Buffer.from(bytes);
}

function codeAt(key: Buffer, counter: number) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", key).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

// The last accepted step, so a code cannot be used twice (kept across hot reloads; per server instance).
const g = globalThis as unknown as { plTotpLast?: { step: number } };
const last = (g.plTotpLast ??= { step: 0 });

/** True when the code matches now or one step either side (phone clocks drift). */
export function checkCode(key: Buffer, code: unknown, now = Date.now()): boolean {
  if (typeof code !== "string") return false;
  const c = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return false;
  const step = Math.floor(now / 1000 / STEP);
  for (const s of [step - 1, step, step + 1]) {
    if (s > last.step && timingSafeEqual(Buffer.from(codeAt(key, s)), Buffer.from(c))) {
      last.step = s;
      return true;
    }
  }
  return false;
}
