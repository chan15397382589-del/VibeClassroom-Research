import "server-only";
import { createHash, createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getDB } from "@/lib/supabase-admin";
import { GUEST_COOLDOWN_SECONDS, GUEST_DAILY_LIMIT, GUEST_IMAGE_DAILY_LIMIT, GUEST_SITE_DAILY_LIMIT } from "@/lib/guest-policy";

export const GUEST_COOKIE = "vibe_guest_session";
export const SESSION_AGE = 7 * 86400;
const BUCKET = "vibe-guest-access";
const options = { contentType: "application/json", upsert: false, cacheControl: "0" };

export class GuestError extends Error {
  constructor(message: string, readonly status: number, readonly retryAfter?: number) { super(message); }
}

export function guestErrorResponse(cause: unknown) {
  const e = cause instanceof GuestError ? cause : new GuestError("访客服务暂时不可用，请稍后再试。", 503);
  return NextResponse.json({ error: e.message }, { status: e.status, headers: {
    "Cache-Control": "no-store", ...(e.retryAfter ? { "Retry-After": String(e.retryAfter) } : {}),
  } });
}

export function requireSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  let parsed: URL;
  try { parsed = new URL(origin); } catch { throw new GuestError("请求来源无效。", 403); }
  // Next may expose its internal localhost origin. The HTTP Host identifies the public request.
  const host = request.headers.get("host");
  const protocol = process.env.VERCEL === "1" ? "https:" : (request.headers.get("x-forwarded-proto")?.split(",")[0].trim() === "https" ? "https:" : request.nextUrl.protocol);
  if (parsed.origin !== origin || parsed.host !== host || parsed.protocol !== protocol ||
      request.headers.get("sec-fetch-site") === "cross-site") throw new GuestError("请求来源无效。", 403);
}

export async function readGuestBody(request: NextRequest, max: number): Promise<Record<string, unknown>> {
  requireSameOrigin(request);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new GuestError("请发送 JSON。", 415);
  const reader = request.body?.getReader();
  if (!reader) throw new GuestError("请求为空。", 400);
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > max) { await reader.cancel(); throw new GuestError("请求内容过长。", 413); }
    chunks.push(value);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch { /* Respond with the same message for all invalid JSON. */ }
  throw new GuestError("请求格式错误。", 400);
}

function signature(payload: string) {
  const key = process.env.GUEST_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || key.length < 32) throw new Error("Guest signing key unavailable");
  return createHmac("sha256", key).update("vibe:guest:session:v1:" + payload).digest("base64url");
}
export function issueGuestCookie(id: string) {
  const payload = [id, Math.floor(Date.now() / 1000) + SESSION_AGE, randomBytes(12).toString("hex")].join(".");
  return payload + "." + signature(payload);
}
export function guestIdentity(cookie?: string) {
  if (!cookie || cookie.length > 180) return null;
  const [id, expires, nonce, mac, extra] = cookie.split(".");
  if (extra !== undefined || !/^[a-f0-9-]{36}$/.test(id) || !/^\d{10}$/.test(expires) ||
      !/^[a-f0-9]{24}$/.test(nonce) || !/^[\w-]{43}$/.test(mac || "") || Number(expires) <= Date.now()/1000) return null;
  const expected = signature([id, expires, nonce].join("."));
  return timingSafeEqual(Buffer.from(expected), Buffer.from(mac)) ? id : null;
}

function bucket() { return getDB().storage.from(BUCKET); }
function code(error: unknown) {
  return error && typeof error === "object" && "statusCode" in error ? Number(error.statusCode) : 0;
}
function conflict(error: { message: string }) { return code(error) === 409 || /already exists|duplicate/i.test(error.message); }
function missing(error: { message: string }) { return code(error) === 404 || /object not found/i.test(error.message); }
export function accountKey(name: string) { return createHash("sha256").update("guest:" + name.toLowerCase()).digest("hex"); }
function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
    (err, key) => err ? reject(err) : resolve(key)));
}
export async function registerGuest(key: string, password: string) {
  const salt = randomBytes(16).toString("hex");
  const id = randomUUID();
  const hash = (await derive(password, salt)).toString("hex");
  const { error } = await bucket().upload("accounts/" + key + ".json", JSON.stringify({ id, salt, hash }), options);
  if (error) {
    if (conflict(error)) throw new GuestError("该账号不可用，请换一个账号。", 409);
    throw error;
  }
  return id;
}
export async function loginGuest(key: string, password: string) {
  const { data, error } = await bucket().download("accounts/" + key + ".json");
  if (error && !missing(error)) throw error;
  const row = data ? JSON.parse(await data.text()) : null;
  const derived = await derive(password, row?.salt || "unregistered-guest");
  if (!row || typeof row.hash !== "string" || !/^[0-9a-f]{128}$/.test(row.hash) ||
      !timingSafeEqual(derived, Buffer.from(row.hash, "hex"))) throw new GuestError("账号或密码错误。", 401);
  return row.id as string;
}

// Unique object names reserve a slot atomically across regions and serverless instances.
// A stale list may cause a conflict, but an existing reservation can never be overwritten.
async function reserve(prefix: string, windowSeconds: number, max: number, message: string, cooldown = 0) {
  const now = Date.now();
  const localNow = now + 8 * 3600_000;
  const window = Math.floor(localNow / (windowSeconds * 1000));
  const day = new Date(localNow).toISOString().slice(0, 10);
  const dir = "limits/" + day;
  const base = prefix + "-" + window + "-";
  const latest = await bucket().list(dir, { search: base, limit: 1, sortBy: { column: "name", order: "desc" } });
  if (latest.error) throw latest.error;
  const last = latest.data[0];
  let previous = last;
  if (!last && cooldown && (localNow % (windowSeconds * 1000)) < cooldown * 1000) {
    const yesterday = new Date(localNow - 86400_000).toISOString().slice(0, 10);
    const earlier = await bucket().list("limits/" + yesterday, {
      search: prefix + "-" + (window - 1) + "-", limit: 1, sortBy: { column: "name", order: "desc" },
    });
    if (earlier.error) throw earlier.error;
    previous = earlier.data[0];
  }
  const resetIn = Math.ceil(((window + 1) * windowSeconds * 1000 - localNow) / 1000);
  if (previous && cooldown) {
    const created = Date.parse(previous.created_at ?? "");
    if (!Number.isFinite(created)) throw new Error("Guest reservation timestamp unavailable");
    const retry = Math.ceil((created + cooldown * 1000 - now) / 1000);
    if (retry > 0) throw new GuestError("生成请求间隔太短，请在 " + retry + " 秒后再试。", 429, retry);
  }
  let slot = last ? Number(last.name.slice(base.length, -5)) + 1 : 1;
  if (!Number.isSafeInteger(slot) || slot < 1) throw new Error("Unexpected guest quota record");
  for (; slot <= max; slot++) {
    const path = dir + "/" + base + String(slot).padStart(4, "0") + ".json";
    const claim = await bucket().upload(path, "{}", options);
    if (!claim.error) return path;
    if (!conflict(claim.error)) throw claim.error;
    if (cooldown) throw new GuestError("已有一个生成请求，请稍后再试。", 429, cooldown);
  }
  throw new GuestError(message, 429, resetIn);
}

export async function limitGuestAuth(mode: "login" | "register", key: string) {
  if (mode === "register") {
    await reserve("register", 3600, 30, "本小时访客注册已达上限，请稍后再来。");
  } else {
    await reserve("login-site", 900, 150, "登录请求较多，请稍后再试。");
    await reserve("login-account-" + key, 900, 12, "该账号尝试次数过多，请稍后再试。");
  }
}
export async function reserveGeneration(id: string, kind: "game" | "image" = "game") {
  const image = kind === "image";
  const personalSlot = await reserve((image ? "image-account-" : "generation-account-") + id, 86400,
    image ? GUEST_IMAGE_DAILY_LIMIT : GUEST_DAILY_LIMIT,
    image ? "今天的访客生图额度已用完，明天可以继续。" : "今天的访客游戏额度已用完，明天可以继续。", GUEST_COOLDOWN_SECONDS);
  try {
    await reserve("generation-site", 86400, GUEST_SITE_DAILY_LIMIT, "本站今天的访客生成额度已用完，请明天再来。");
  } catch (error) {
    // The model has not been called. Release this account's exact reservation.
    await bucket().remove([personalSlot]);
    throw error;
  }
}

// Only expiry folders are pruned, never account records. Bounded work on active days.
export async function pruneOldLimits() {
  if (Math.random() > 0.04) return;
  const store = bucket();
  const { data } = await store.list("limits", { limit: 1, sortBy: { column: "name", order: "asc" } });
  const day = data?.[0]?.name;
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day >= new Date(Date.now() - 86400_000).toISOString().slice(0,10)) return;
  const dir = "limits/" + day;
  const { data: files } = await store.list(dir, { limit: 200 });
  if (files?.length) await store.remove(files.map(file => dir + "/" + file.name));
}
