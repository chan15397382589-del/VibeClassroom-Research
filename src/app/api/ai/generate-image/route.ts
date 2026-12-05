import { NextRequest, NextResponse } from "next/server";
import { getClassroomAI, gameModel } from "@/lib/classroom-ai";
import { generateGameImage } from "@/lib/game-image";
import { parseDrawingInput } from "@/lib/drawing-input";
import { getSupabaseAdmin } from "@/lib/deepseek";

export const maxDuration = 180;

// 优化游戏提示词
async function refinePrompt(rawPrompt: string): Promise<string> {
  try {
    const response = await getClassroomAI().chat.completions.create({
      model: gameModel,
      max_completion_tokens: 500,
      messages: [
        {
          role: "system",
          content: "你是游戏设计专家。将用户的原始描述优化为简洁清晰的游戏画面提示词，用于AI文生图。返回优化后的英文提示词。",
        },
        { role: "user", content: rawPrompt },
      ],
    });
    return response.choices?.[0]?.message?.content || rawPrompt;
  } catch {
    return rawPrompt;
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get("Authorization")?.replace("Bearer ", "") || "";
    if (!token) return NextResponse.json({ error: "未登录" }, { status: 401 });
    const { data: { user }, error: authError } = await getSupabaseAdmin().auth.getUser(token);
    if (authError || !user) return NextResponse.json({ error: "认证失败" }, { status: 401 });

    const input = await req.json();
    const { size } = input;
    let drawing;
    try { drawing = parseDrawingInput(input, 20000); }
    catch (cause) { return NextResponse.json({ error: cause instanceof Error ? cause.message : "画面请求无效。" }, { status: 400 }); }

    if (size && !["1024x1024", "1536x1024", "1024x1536", "auto"].includes(size)) {
      return NextResponse.json({ error: "不支持的图片尺寸" }, { status: 400 });
    }

    const refinedPrompt = input.mode ? drawing.prompt : await refinePrompt(input.prompt);
    const base64Image = await generateGameImage(refinedPrompt, size || "1024x1024", 0, drawing.reference);

    if (!base64Image) {
      return NextResponse.json({ error: "未能生成图片" }, { status: 500 });
    }

    if (req.headers.get("accept") === "image/png") {
      return new NextResponse(new Uint8Array(Buffer.from(base64Image, "base64")), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" } });
    }
    return NextResponse.json({
      image: `data:image/png;base64,${base64Image}`,
      prompt: refinedPrompt,
    });
  } catch (err: any) {
    console.error("Image generation failed", { status: err?.status, code: err?.code });
    return NextResponse.json({ error: "图片生成失败，请稍后重试" }, { status: err?.status === 429 ? 429 : 502 });
  }
}
