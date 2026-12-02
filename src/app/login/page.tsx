"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/components/SupabaseProvider";
import { useRouter } from "next/navigation";
import { Gamepad2, GraduationCap, LoaderCircle, ShieldCheck } from "lucide-react";
import { fetchUserProfile } from "@/lib/classroom-profile";
import LoginGameCollage from "@/components/LoginGameCollage";

// 角色类型
type LoginMode = "student" | "admin";

function friendlyLoginError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (/invalid login credentials/i.test(message)) return "学号或密码错误";
  if (/email not confirmed/i.test(message)) return "账号尚未启用，请联系老师";
  if (/failed to fetch|network|timeout/i.test(message)) return "网络或认证服务暂时不可用，请稍后重试";
  return message || "登录失败，请稍后重试";
}

function clearStaleStorage() {
  const keysToRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && (key.startsWith("sb-") || key.startsWith("supabase."))) {
      keysToRemove.push(key);
    }
  }
  keysToRemove.forEach((key) => localStorage.removeItem(key));
}

export default function LoginPage() {
  const [mode, setMode] = useState<LoginMode>("student");
  const [checkingSession, setCheckingSession] = useState(true);
  // 管理员字段
  const [email, setEmail] = useState("");
  // 学生字段
  const [studentId, setStudentId] = useState("");
  // 公共字段
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  // 检测是否已有活跃 session，自动跳转到对应门户
  // 如果 URL 带有 ?action=switch，则显示登录表单（用于切换账号）
  useEffect(() => {
    const checkSession = async () => {
      const searchParams = new URLSearchParams(window.location.search);
      const isSwitch = searchParams.get("action") === "switch";

      if (isSwitch) {
        // 切换账号必须先移除当前浏览器中的旧会话，避免角色串用。
        await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
        clearStaleStorage();
        setCheckingSession(false);
        return;
      }

      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          // 已有会话，由服务端同时验证 token、用户档案和角色。
          const profile = await fetchUserProfile(session);
          if (profile.role === "admin") {
            router.replace("/admin");
          } else {
            router.replace("/student");
          }
          return;
        }
      } catch (sessionError) {
        const status = Number((sessionError as { status?: number })?.status || 0);
        if (status === 401 || status === 403) {
          await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
          clearStaleStorage();
        } else {
          setError(friendlyLoginError(sessionError));
        }
      }

      setCheckingSession(false);
    };
    checkSession();
  }, [router]);

  const handleLogin = async () => {
    setLoading(true);
    setError("");

    try {
      if (mode === "student") {
        // ====== 学生登录：学号 + 密码 ======
        if (!studentId.trim()) {
          setError("请输入学号");
          return;
        }
        if (!password) {
          setError("请输入密码");
          return;
        }

        // 学号作为邮箱标识登录（注册时 email 格式为 学号@ai-game.student）
        const studentEmail = `${studentId.trim()}@ai-game.student`;

        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: studentEmail,
          password,
        });

        if (authError) throw authError;

        const profile = await fetchUserProfile(data.session);
        if (profile.role !== "student") {
          await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
          throw new Error("该账号不是学生账号，请使用管理员入口");
        }

        router.replace("/student");
      } else {
        // ====== 管理员登录：邮箱 + 密码 ======
        if (!email.trim()) {
          setError("请输入管理员账号");
          return;
        }
        if (!password) {
          setError("请输入密码");
          return;
        }

        // "admin" 自动转为 admin@ai-game.admin
        const adminEmail = email.trim() === "admin" ? "admin@ai-game.admin" : email.trim();

        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: adminEmail,
          password,
        });

        if (authError) throw authError;

        const profile = await fetchUserProfile(data.session);
        if (profile.role !== "admin") {
          await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
          throw new Error("该账号不是管理员账号，请在学生入口登录");
        }

        router.replace("/admin");
      }
    } catch (err: unknown) {
      setError(friendlyLoginError(err));
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <main className="login-screen login-screen-loading">
        <div className="login-loading flex items-center gap-3" role="status">
          <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
          正在检查登录状态
        </div>
      </main>
    );
  }

  const isStudent = mode === "student";

  return (
    <main className="login-screen">
      <div className="login-layout">
        <section className="login-showcase" aria-label="VibeClassroom">
          <div className="login-identity">
            <Gamepad2 className="h-8 w-8 text-indigo-600" aria-hidden="true" />
            <span>VibeClassroom</span>
          </div>
          <p className="login-slogan">和 AI 一起，<br />创造你的<br /><span>小游戏</span><b>。</b></p>
          <LoginGameCollage />
        </section>

        <section className="login-card" aria-label="登录课堂">
          <Gamepad2 className="login-form-mark" aria-hidden="true" />
          <h1 className="login-title">AI 游戏创作课堂</h1>
          <div className="login-tabs" role="group" aria-label="登录身份">
            {([
              { id: "student", label: "学生登录", Icon: GraduationCap },
              { id: "admin", label: "管理员登录", Icon: ShieldCheck },
            ] as const).map(({id, label, Icon}) => (
              <button
                key={id}
                type="button"
                aria-pressed={mode === id}
                className="login-tab"
                onClick={() => { setMode(id); setError(""); setPassword(""); }}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          <form className="login-fields" onSubmit={(event) => { event.preventDefault(); if (!loading) void handleLogin(); }}>
            <div>
              <label htmlFor="login-username">{isStudent ? "学号" : "教师账号"}</label>
              <input
                id="login-username"
                className="login-input"
                value={isStudent ? studentId : email}
                onChange={(event) => isStudent ? setStudentId(event.target.value) : setEmail(event.target.value)}
                placeholder={isStudent ? "请输入你的学号" : "请输入教师账号"}
                autoComplete="username"
              />
            </div>
            <div>
              <label htmlFor="login-password">密码</label>
              <input
                id="login-password"
                type="password"
                className="login-input"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="请输入密码"
                autoComplete="current-password"
              />
            </div>
            {error && <div className="login-error" role="alert">{error}</div>}
            <button type="submit" disabled={loading} className="login-submit">
              {loading ? <><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />登录中</> : isStudent ? "登录课堂" : "进入教师后台"}
            </button>
          </form>
          <div className="login-entry-links">
            <a href="/guest">游客体验</a>
            <a href="/cat/review">专家评分</a>
          </div>
        </section>
      </div>
    </main>
  );
}
