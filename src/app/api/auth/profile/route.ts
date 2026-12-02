import { NextRequest, NextResponse } from "next/server";
import { getDB } from "@/lib/supabase-admin";

function unauthorized(message = "登录状态已失效") {
  return NextResponse.json(
    { error: message },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}

// 服务端统一验证 Supabase access token 与 public.users 身份档案。
// 登录页和后续页面不再依赖浏览器端 RLS 来判断角色。
export async function GET(request: NextRequest) {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token) return unauthorized();

  try {
    const db = getDB();
    const {
      data: { user },
      error: authError,
    } = await db.auth.getUser(token);

    if (authError) {
      if (authError.status === 429 || !authError.status || authError.status >= 500) {
        return NextResponse.json(
          { error: "身份验证服务暂时不可用，请重试" },
          { status: 503, headers: { "Cache-Control": "no-store" } },
        );
      }
      return unauthorized();
    }
    if (!user) return unauthorized();

    const { data: profile, error: profileError } = await db
      .from("users")
      .select("id,name,student_id,role,grade,class_num")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      console.error("[身份档案] 查询失败:", profileError.message);
      return NextResponse.json(
        { error: "身份档案暂时不可用" },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (!profile || !["student", "admin"].includes(profile.role)) {
      return NextResponse.json(
        { error: "账号缺少有效的学生或管理员身份" },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(profile, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[身份档案] 服务异常:", error);
    return NextResponse.json(
      { error: "身份验证服务暂时不可用" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
