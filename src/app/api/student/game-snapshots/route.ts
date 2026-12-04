import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/deepseek";

async function getUser(req: NextRequest) {
  const token = req.headers.get("Authorization")?.replace("Bearer ", "") || "";
  if (!token) return null;
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) return null;
  return user;
}

// GET — 获取当前学生的游戏快照历史
export async function GET(req: NextRequest) {
  try {
    const user = await getUser(req);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const id = req.nextUrl.searchParams.get("id");
    if (id) {
      const { data, error } = await supabaseAdmin.from("game_snapshots")
        .select("id, conversation_id, html_code").eq("user_id", user.id).eq("id", id).maybeSingle();
      if (error) throw error;
      return data ? NextResponse.json(data) : NextResponse.json({ error: "找不到这个游戏版本" }, { status: 404 });
    }
    const fields = req.nextUrl.searchParams.get("view") === "summary" ? "id, conversation_id, created_at" : "*";
    const { data, error } = await supabaseAdmin.from("game_snapshots").select(fields)
      .eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    console.error("[game-snapshots] GET error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
