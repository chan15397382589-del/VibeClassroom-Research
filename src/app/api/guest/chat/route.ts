import { NextRequest, NextResponse } from "next/server";
import { createGuestChatCompletion } from "@/lib/deepseek";
import { chatQueue } from "@/lib/requestQueue";
import { checkRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

type GuestMessage = { role: "user" | "assistant"; content: string };

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 120_000) {
    return NextResponse.json({ error: "对话内容过长" }, { status: 413 });
  }

  const visitorKey = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
  if (!checkRateLimit(`guest-chat:${visitorKey}`, 8, 60_000).allowed) {
    return NextResponse.json({ error: "操作太频繁，请稍后再试" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  const currentCode = input.currentCode;
  const generate = input.generate === true;
  const messages = input.messages;
  if (typeof currentCode !== "string" || currentCode.length > 50_000) {
    return NextResponse.json({ error: "游戏代码格式错误或过长" }, { status: 400 });
  }
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 20) {
    return NextResponse.json({ error: "对话数量无效" }, { status: 400 });
  }
  if (!messages.every((message): message is GuestMessage =>
    !!message && typeof message === "object" &&
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string" &&
    message.content.trim().length > 0 && message.content.length <= 4_000
  ) || messages[messages.length - 1].role !== "user") {
    return NextResponse.json({ error: "对话格式错误" }, { status: 400 });
  }
  if (generate && currentCode) {
    return NextResponse.json({ error: "已有游戏代码，请使用修改功能" }, { status: 400 });
  }

  try {
    const completion = await chatQueue.add(() => createGuestChatCompletion(messages, currentCode, generate));
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();
        const send = (value: object | string) => controller.enqueue(encoder.encode(`data: ${typeof value === "string" ? value : JSON.stringify(value)}\n\n`));
        try {
          for await (const chunk of completion) {
            const content = chunk.choices?.[0]?.delta?.content;
            if (content) send({ content });
          }
        } catch (error) {
          console.error("[guest-chat] AI stream failed:", error);
          send({ error: "AI 回复中断，请重试" });
        } finally {
          send("[DONE]");
          controller.close();
        }
      },
    });
    return new NextResponse(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[guest-chat] AI request failed:", error instanceof Error ? error.name : "unknown");
    if (error && typeof error === "object" && "status" in error && error.status === 402) {
      return NextResponse.json({ error: "AI 服务额度不足，请联系网站管理员" }, { status: 503 });
    }
    return NextResponse.json({ error: "AI 服务暂时不可用，请稍后再试" }, { status: 502 });
  }
}
