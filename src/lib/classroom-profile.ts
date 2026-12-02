import type { Session } from "@supabase/supabase-js";

type UserProfile = {
  id: string;
  name: string;
  role: "student" | "admin";
};

// 登录跳转和课堂内导航共享一次服务端验证。刷新页面、换 token 或退出都会重新校验。
let recent: { token: string; userId: string; expires: number; request: Promise<UserProfile> } | undefined;

export function clearClassroomProfile() {
  recent = undefined;
}

async function requestProfile(session: Session): Promise<UserProfile> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch("/api/auth/profile", {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
      signal: controller.signal,
    });
    const payload: unknown = await response.json();
    const body = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
    if (!response.ok) {
      throw Object.assign(new Error(typeof body.error === "string" ? body.error : "无法验证账号身份"), { status: response.status });
    }
    if (body.id !== session.user.id || (body.role !== "admin" && body.role !== "student")) {
      throw new Error("账号身份校验失败，请重新登录");
    }
    return { id: session.user.id, role: body.role, name: typeof body.name === "string" ? body.name : "" };
  } catch (error) {
    if (controller.signal.aborted) throw new Error("连接课堂超时，请重试");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export function fetchUserProfile(session: Session): Promise<UserProfile> {
  if (recent?.token === session.access_token && recent.userId === session.user.id && recent.expires > Date.now()) {
    return recent.request;
  }
  const request = requestProfile(session).catch((error) => {
    if (recent?.request === request) clearClassroomProfile();
    throw error;
  });
  recent = { token: session.access_token, userId: session.user.id, expires: Date.now() + 45000, request };
  return request;
}
