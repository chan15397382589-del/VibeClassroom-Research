import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/deepseek";

// 获取当前用户（从 token）
async function getUser(req: NextRequest) {
  const token = req.headers.get("Authorization")?.replace("Bearer ", "") || "";
  if (!token) return null;
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) return null;
  return user;
}

// GET - 获取对话文档列表
export async function GET(req: NextRequest) {
  try {
    const user = await getUser(req);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const id = req.nextUrl.searchParams.get("id");
    if (id) {
      const { data, error } = await supabaseAdmin.from("conversations")
        .select("id, html_code").eq("user_id", user.id).eq("id", id).maybeSingle();
      if (error) throw error;
      return data ? NextResponse.json(data) : NextResponse.json({ error: "找不到这段对话" }, { status: 404 });
    }

    const summary = req.nextUrl.searchParams.get("view") === "summary";
    const byUser = () => supabaseAdmin.from("conversations");
    const index = summary
      ? byUser().select("id, title, updated_at")
      : byUser().select("id, title, html_code, reflection, created_at, updated_at");
    const [rows, games] = await Promise.all([
      index.eq("user_id", user.id).order("updated_at", { ascending: false }).order("id").limit(50),
      summary ? byUser().select("id").eq("user_id", user.id).neq("html_code", "")
        .order("updated_at", { ascending: false }).order("id").limit(50) : null,
    ]);
    if (rows.error) throw rows.error;
    if (games?.error) throw games.error;
    const gameIds = new Set(games?.data?.map(game => game.id));
    const ids = rows.data.map(row => row.id);
    const counts = new Map<string, number>();
    if (ids.length) {
      const size = 1000;
      for (let offset = 0; ; offset += size) {
        const page = await supabaseAdmin.from("messages").select("session_id")
          .eq("user_id", user.id).in("session_id", ids).order("id").range(offset, offset + size - 1);
        if (page.error) throw page.error;
        for (const row of page.data) counts.set(row.session_id, (counts.get(row.session_id) ?? 0) + 1);
        if (page.data.length < size) break;
      }
    }
    const result = rows.data.map(row => ({
      ...row, has_game: summary ? gameIds.has(row.id) : ("html_code" in row && !!row.html_code),
      message_count: counts.get(row.id) ?? 0,
    }));
    return NextResponse.json(result);
  } catch (error: any) {
    console.error("[sessions] GET 异常:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - 创建新对话文档
export async function POST(req: NextRequest) {
  try {
    const user = await getUser(req);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    // 创建新对话
    const { data, error } = await supabaseAdmin
      .from("conversations")
      .insert({ user_id: user.id, title: "新对话" })
      .select()
      .single();

    if (error) {
      console.error("[sessions] POST 插入失败:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data);
  } catch (error: any) {
    console.error("[sessions] POST 异常:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE - 删除对话文档及其所有消息
export async function DELETE(req: NextRequest) {
  try {
    const user = await getUser(req);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const { id } = await req.json();

    if (!id) {
      return NextResponse.json({ error: "缺少对话 ID" }, { status: 400 });
    }

    // 验证该对话属于当前用户
    const { data: conv } = await supabaseAdmin
      .from("conversations")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (!conv) {
      return NextResponse.json({ error: "对话不存在或无权操作" }, { status: 404 });
    }

    // 删除该对话的所有消息
    const { error: msgError } = await supabaseAdmin
      .from("messages")
      .delete()
      .eq("session_id", id);

    if (msgError) {
      console.error("[sessions] 删除消息失败:", msgError);
      return NextResponse.json({ error: "删除消息失败: " + msgError.message }, { status: 500 });
    }

    // 删除对话文档
    const { error } = await supabaseAdmin
      .from("conversations")
      .delete()
      .eq("id", id);

    if (error) {
      console.error("[sessions] 删除对话失败:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[sessions] DELETE 异常:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PATCH - 更新对话文档（标题或游戏代码）
export async function PATCH(req: NextRequest) {
  try {
    const user = await getUser(req);
    if (!user) {
      return NextResponse.json({ error: "未登录" }, { status: 401 });
    }

    const { id, title, html_code, reflection } = await req.json();

    if (!id) {
      return NextResponse.json({ error: "缺少对话 ID" }, { status: 400 });
    }

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (title !== undefined && typeof title === "string" && title.length <= 100) updates.title = title;
    if (html_code !== undefined && typeof html_code === "string" && html_code.length <= 1000000) updates.html_code = html_code;
    if (reflection !== undefined && typeof reflection === "string" && reflection.length <= 10000) updates.reflection = reflection;

    const { data, error } = await supabaseAdmin
      .from("conversations")
      .update(updates)
      .eq("id", id)
      .eq("user_id", user.id)
      .select()
      .single();

    if (error) {
      console.error("[sessions] PATCH 更新失败:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // 保存游戏快照（记录每次生成/修改的游戏代码）
    if (html_code !== undefined && html_code) {
      try {
        await supabaseAdmin
          .from("game_snapshots")
          .insert({
            user_id: user.id,
            conversation_id: id,
            html_code,
          });
      } catch (snapErr: any) {
        console.error("[sessions] 快照保存失败:", snapErr.message);
        // 不影响主流程，游戏代码已保存到 conversations
      }
    }

    return NextResponse.json(data);
  } catch (error: any) {
    console.error("[sessions] PATCH 异常:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
