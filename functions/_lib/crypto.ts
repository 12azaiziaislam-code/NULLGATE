import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';

export const USER_COOKIE_NAME = 'ng_user_session';
export const ADMIN_COOKIE_NAME = 'ng_admin_session';

const UNAMBIGUOUS_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const TOKEN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

export function randomFromAlphabet(length: number, alphabet: string): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function generateUserId(): string {
  return `usr_${randomFromAlphabet(8, ID_ALPHABET)}`;
}

export function generateCodeId(): string {
  return `cod_${randomFromAlphabet(12, ID_ALPHABET)}`;
}

export function generateSubToken(): string {
  return randomFromAlphabet(32, TOKEN_ALPHABET);
}

export function generateActivationCode(prefix: string): string {
  const cleanPrefix = prefix
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6) || 'NG';
  const partA = randomFromAlphabet(4, UNAMBIGUOUS_ALPHABET);
  const partB = randomFromAlphabet(4, UNAMBIGUOUS_ALPHABET);
  return `${cleanPrefix}-${partA}-${partB}`;
}

export function toBase64Utf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function fromBase64Utf8(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64url: string): Uint8Array {
  const pad = b64url.length % 4 === 0 ? '' : '='.repeat(4 - (b64url.length % 4));
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function timingSafeEqual(a: string, b: string): boolean {
  const aBytes = new TextEncoder().encode(a);
  const bBytes = new TextEncoder().encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signJwt<T extends object>(
  payload: Omit<T, 'iat' | 'exp'>,
  secret: string,
  ttlSeconds: number
): Promise<string> {
  const iat = nowUnix();
  const exp = iat + ttlSeconds;
  const headerB64 = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payloadB64 = toBase64Url(
    new TextEncoder().encode(JSON.stringify({ ...payload, iat, exp }))
  );
  const signingInput = `${headerB64}.${payloadB64}`;
  const key = await importHmacKey(secret);
  const sig = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput))
  );
  return `${signingInput}.${toBase64Url(sig)}`;
}

export async function verifyJwt<T extends { exp?: number }>(
  token: string,
  secret: string
): Promise<T | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const key = await importHmacKey(secret);
    const sigBytes = fromBase64Url(sigB64);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      new TextEncoder().encode(`${headerB64}.${payloadB64}`)
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64))) as T;
    if (typeof payload.exp === 'number' && payload.exp <= nowUnix()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function isHttpsRequest(c: Context): boolean {
  try {
    const url = new URL(c.req.url);
    return url.protocol === 'https:';
  } catch {
    return true;
  }
}

export function setSessionCookie(
  c: Context,
  name: string,
  token: string,
  maxAgeSeconds: number
): void {
  setCookie(c, name, token, {
    httpOnly: true,
    secure: isHttpsRequest(c),
    sameSite: 'Lax',
    path: '/',
    maxAge: maxAgeSeconds,
  });
}

export function clearSessionCookie(c: Context, name: string): void {
  deleteCookie(c, name, {
    path: '/',
    secure: isHttpsRequest(c),
    sameSite: 'Lax',
  });
}

export function getSessionCookie(c: Context, name: string): string | undefined {
  return getCookie(c, name);
}
