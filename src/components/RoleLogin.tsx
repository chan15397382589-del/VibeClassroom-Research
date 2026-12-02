"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/components/SupabaseProvider";
import { fetchUserProfile } from "@/lib/classroom-profile";
import { GUEST_NAME_PATTERN, GUEST_PASSWORD_MAX, GUEST_PASSWORD_MIN } from "@/lib/guest-policy";

type Role = "guest" | "student" | "teacher";
const names = { guest: "访客", student: "学生", teacher: "教师" };

export default function RoleLogin({ role }: { role: Role }) {
  const router = useRouter();
  const [register, setRegister] = useState(false);
  const [username, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const guest = role === "guest";
  const field = role === "student" ? "学号" : names[role] + "账号";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const name = username.trim();
      if (guest) {
        if (!GUEST_NAME_PATTERN.test(name)) throw new Error("账号须为 4–32 位字母、数字、下划线或短横线。");
        if (register && password !== confirmation) throw new Error("两次输入的密码不一致。");
        const response = await fetch("/api/guest/auth", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: register ? "register" : "login", username: name, password }) });
        if (!response.ok) throw new Error((await response.json()).error || "暂时无法登录，请稍后再试。");
        // A shared computer must not carry a previous classroom identity into the guest workspace.
        if ((await supabase.auth.getSession()).data.session) {
          const { error } = await supabase.auth.signOut({ scope: "local" });
          if (error) throw new Error("原课堂账号尚未退出，请重试。");
        }
        window.location.replace("/guest");
        return;
      }
      const email = role === "student" ? name + "@ai-game.student" : name === "admin" ? "admin@ai-game.admin" : name;
      const result = await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      const profile = await fetchUserProfile(result.data.session);
      if (profile.role !== (role === "student" ? "student" : "admin")) {
        await supabase.auth.signOut({ scope: "local" });
        throw new Error("该账号与所选身份不一致。");
      }
      const cleared = await fetch("/api/guest/auth", { method: "DELETE" });
      if (!cleared.ok) throw new Error("访客状态尚未清除，请重试。");
      router.replace(role === "student" ? "/student" : "/admin");
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : "";
      setError(/invalid login credentials/i.test(detail) ? "账号或密码错误。" :
        /failed to fetch|network|timeout/i.test(detail) ? "连接暂时不可用，请稍后再试。" :
        /email not confirmed/i.test(detail) ? "账号尚未启用，请联系教师。" : detail || "暂时无法登录。");
    } finally { setBusy(false); }
  }

  return <>
    <Link href="/login" className="role-back"><ArrowLeft size={16} aria-hidden="true" />返回身份选择</Link>
    <h1 className="login-title">{names[role]}{register ? "注册" : "登录"}</h1>
    {guest && <div className="login-tabs" role="group" aria-label="访客账号">
      {([false, true] as const).map(create => <button type="button" className="login-tab" key={String(create)} aria-pressed={register === create}
        disabled={busy} onClick={() => { setRegister(create); setError(""); setPassword(""); setConfirmation(""); }}>{create ? "注册账号" : "登录"}</button>)}
    </div>}
    <form className="login-fields" onSubmit={submit}>
      <div><label htmlFor="login-username">{field}</label>
        <input id="login-username" className="login-input" autoComplete="username" autoCapitalize="none" spellCheck={false}
          aria-describedby={guest && register ? "guest-name-hint" : undefined} maxLength={guest ? 32 : 254}
          value={username} onChange={e => setName(e.target.value)} required />
        {guest && register && <p className="role-hint" id="guest-name-hint">自选 4–32 位字母、数字、下划线或短横线。请勿使用真实姓名、手机号或学号。</p>}</div>
      <div><label htmlFor="login-password">密码</label><input id="login-password" type="password" className="login-input"
        autoComplete={register ? "new-password" : "current-password"} minLength={guest ? GUEST_PASSWORD_MIN : undefined}
        maxLength={guest ? GUEST_PASSWORD_MAX : undefined} placeholder={register ? "至少 8 位，建议使用独立密码" : undefined}
        value={password} onChange={e => setPassword(e.target.value)} required /></div>
      {register && <div><label htmlFor="confirm-password">确认密码</label><input id="confirm-password" type="password" className="login-input" autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} required /></div>}
      {error && <p className="login-error" role="alert">{error}</p>}
      <button className="login-submit" disabled={busy}>{busy ? "请稍候…" : register ? "注册并进入" : role === "teacher" ? "进入教师后台" : "进入课堂"}</button>
    </form>
    {role === "teacher" && <div className="login-entry-links"><Link href="/cat/review">专家评分入口</Link></div>}
  </>;
}
