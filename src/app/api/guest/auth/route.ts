import { after, NextRequest, NextResponse } from "next/server";
import { accountKey, GUEST_COOKIE, GuestError, guestErrorResponse, issueGuestCookie, limitGuestAuth,
  loginGuest, pruneOldLimits, readGuestBody, registerGuest, requireSameOrigin, SESSION_AGE } from "@/lib/guest-access";
import { GUEST_NAME_PATTERN, GUEST_PASSWORD_MAX, GUEST_PASSWORD_MIN } from "@/lib/guest-policy";

function response(request: NextRequest, value: string, age: number) {
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(GUEST_COOKIE, value, {
    path: "/", httpOnly: true, sameSite: "lax", secure: process.env.VERCEL === "1" || request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https", maxAge: age,
  });
  return res;
}
export async function POST(request: NextRequest) {
  try {
    const { mode, username, password } = await readGuestBody(request, 2048);
    if (mode !== "register" && mode !== "login") throw new GuestError("请求格式错误。", 400);
    if (typeof username !== "string" || !GUEST_NAME_PATTERN.test(username) ||
        typeof password !== "string" || password.length < GUEST_PASSWORD_MIN || password.length > GUEST_PASSWORD_MAX)
      throw new GuestError("账号须为 4–32 位字母、数字、下划线或短横线，密码须为 8–128 位。", 400);
    const key = accountKey(username);
    await limitGuestAuth(mode, key);
    after(() => pruneOldLimits().catch(() => undefined));
    const id = mode === "register" ? await registerGuest(key, password) : await loginGuest(key, password);
    return response(request, issueGuestCookie(id), SESSION_AGE);
  } catch (e) { return guestErrorResponse(e); }
}
export async function DELETE(request: NextRequest) {
  try { requireSameOrigin(request); return response(request, "", 0); }
  catch (e) { return guestErrorResponse(e); }
}
