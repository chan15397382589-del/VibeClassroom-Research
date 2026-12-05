import { NextRequest, NextResponse } from "next/server";
import { generateGameImage } from "@/lib/game-image";
import { parseDrawingInput } from "@/lib/drawing-input";
import { MAX_REFERENCE_CHARS } from "@/lib/drawing-request";
import { GUEST_COOKIE, guestErrorResponse, guestIdentity, readGuestBody, reserveGeneration } from "@/lib/guest-access";
import { GUEST_IMAGE_PROMPT_MAX } from "@/lib/guest-policy";

export const maxDuration = 180;

export async function POST(request: NextRequest) {
  try {
    const guestId = guestIdentity(request.cookies.get(GUEST_COOKIE)?.value);
    if (!guestId) return NextResponse.json({ error: "请先登录访客账号。" }, { status: 401 });
    if (request.headers.get("x-guest-workspace") !== guestId) {
      return NextResponse.json({ error: "访客账号已切换，请刷新工作区。" }, { status: 409 });
    }
    const input = await readGuestBody(request, MAX_REFERENCE_CHARS + 65536);
    let drawing;
    try { drawing = parseDrawingInput(input, GUEST_IMAGE_PROMPT_MAX); }
    catch (cause) { return NextResponse.json({ error: cause instanceof Error ? cause.message : "画面请求无效。" }, { status: 400 }); }
    await reserveGeneration(guestId, "image");
    try {
      const png = await generateGameImage(drawing.prompt, "1024x1024", 0, drawing.reference);
      if (!png) throw new Error("Empty image");
      return new NextResponse(new Uint8Array(Buffer.from(png, "base64")), {
        headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" },
      });
    } catch (error) {
      const status = error && typeof error === "object" && "status" in error ? error.status : undefined;
      console.error("[guest-image] generation failed", { status });
      return NextResponse.json({ error: status === 429 ? "生图服务繁忙，请稍后重试。" : "图片生成失败，请稍后重试。" }, { status: status === 429 ? 429 : 502 });
    }
  } catch (cause) { return guestErrorResponse(cause); }
}
