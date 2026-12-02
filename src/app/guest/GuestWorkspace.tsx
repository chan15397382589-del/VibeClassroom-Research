"use client";

import { GUEST_DAILY_LIMIT } from "@/lib/guest-policy";
import { WindowDots } from "@/components/GameWindowBar";

import { useEffect, useRef, useState } from "react";
import { Gamepad2, Lightbulb, LoaderCircle, RotateCcw, Sparkles } from "lucide-react";

type Phase = "ideation" | "create";
type ChatMessage = { role: "user" | "assistant"; content: string };
type GameIdea = { name: string; type: string; rule: string; character: string; world: string };

const EMPTY_IDEA: GameIdea = { name: "", type: "", rule: "", character: "", world: "" };
const GAME_TYPES = ["跑酷", "躲避", "接物", "迷宫", "闯关"];

function visibleMessage(content: string): string {
  const withoutCode = content.replace(/```html\s*[\s\S]*?(?:```|$)/gi, "\n[游戏代码已显示在右侧预览]\n");
  const htmlStart = withoutCode.search(/<!doctype html|<html[\s>]/i);
  return (htmlStart >= 0 ? withoutCode.slice(0, htmlStart) + "\n[游戏代码已显示在右侧预览]" : withoutCode).trim();
}

function extractHtml(content: string): string | null {
  const fenced = content.match(/```html\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim();
  if (candidate && /<!doctype html|<html[\s>]/i.test(candidate)) return candidate;
  const start = content.search(/<!doctype html|<html[\s>]/i);
  const end = content.toLowerCase().lastIndexOf("</html>");
  return start >= 0 && end > start ? content.slice(start, end + 7).trim() : null;
}

function gamePrompt(idea: GameIdea): string {
  return `请帮我制作一个完整、可以直接试玩的 HTML5 网页游戏。游戏名：${idea.name.trim()}。游戏类型：${idea.type.trim() || "自选"}。核心规则：${idea.rule.trim()}。主角：${idea.character.trim() || "由你根据规则设计"}。场景：${idea.world.trim() || "由你根据规则设计"}。请直接给出完整 HTML 代码，包含键盘或触屏操作、得分或胜负条件。`;
}

export default function GuestWorkspace({ guestId }: { guestId: string }) {
  const storageKey = "vibeclassroom_guest_game_v2:" + guestId;
  const [phase, setPhase] = useState<Phase>("ideation");
  const [idea, setIdea] = useState<GameIdea>(EMPTY_IDEA);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [htmlCode, setHtmlCode] = useState("");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const busyRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const state = JSON.parse(saved) as { phase?: Phase; idea?: GameIdea; messages?: ChatMessage[]; htmlCode?: string };
        if (state.phase === "ideation" || state.phase === "create") setPhase(state.phase);
        if (state.idea && typeof state.idea.name === "string") setIdea({ ...EMPTY_IDEA, ...state.idea });
        if (Array.isArray(state.messages)) setMessages(state.messages.filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string").slice(-20));
        if (typeof state.htmlCode === "string") setHtmlCode(state.htmlCode.slice(0, 100_000));
      }
    } catch { /* 损坏的本地体验记录不影响重新开始 */ }
    setLoaded(true);
  }, [storageKey]);

  useEffect(() => {
    if (!loaded || busy) return;
    try { localStorage.setItem(storageKey, JSON.stringify({ phase, idea, messages: messages.slice(-20).map((message) => ({ ...message, content: visibleMessage(message.content) })), htmlCode })); }
    catch { /* 浏览器关闭存储时仍可继续当前体验 */ }
  }, [loaded, busy, phase, idea, messages, htmlCode, storageKey]);

  useEffect(() => { const log = bottomRef.current?.parentElement; if (log) log.scrollTop = log.scrollHeight; }, [messages]);

  function updateIdea(field: keyof GameIdea, value: string) {
    setIdea((current) => ({ ...current, [field]: value }));
  }

  async function askAi(prompt: string, generate: boolean) {
    if (busyRef.current || !prompt.trim()) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    const history: ChatMessage[] = messages.filter((m) => m.content.trim()).slice(-10).map((m) => ({
      role: m.role,
      content: visibleMessage(m.content).slice(0, 4_000) || "已生成游戏代码",
    }));
    const requestMessages = [...history, { role: "user" as const, content: prompt.slice(0, 4_000) }];
    setMessages((current) => [...current, { role: "user", content: prompt }, { role: "assistant", content: "" }]);

    let answer = "";
    try {
      const response = await fetch("/api/guest/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Guest-Workspace": guestId },
        body: JSON.stringify({ messages: requestMessages, currentCode: generate ? "" : htmlCode, generate }),
      });
      if (response.status === 409) { window.location.replace("/guest"); return; }
      if (response.status === 401) { window.location.replace("/login/guest"); return; }
      if (!response.ok || !response.body) {
        const detail: unknown = await response.json().catch(() => ({}));
        const message = detail && typeof detail === "object" && "error" in detail && typeof detail.error === "string"
          ? detail.error
          : "AI 服务暂时不可用";
        throw new Error(message);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let streamError = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let boundary = buffer.indexOf("\n\n");
        while (boundary >= 0) {
          const event = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          if (event.startsWith("data: ")) {
            const data = event.slice(6);
            if (data !== "[DONE]") {
              const parsed = JSON.parse(data) as { content?: string; error?: string };
              if (parsed.error) streamError = parsed.error;
              if (parsed.content) {
                answer += parsed.content;
                setMessages((current) => {
                  const next = [...current];
                  next[next.length - 1] = { role: "assistant", content: answer };
                  return next;
                });
              }
            }
          }
          boundary = buffer.indexOf("\n\n");
        }
      }
      if (streamError) throw new Error(streamError);
      if (!answer.trim()) throw new Error("AI 没有返回内容，请重试");
      const generatedHtml = extractHtml(answer);
      if (generatedHtml) setHtmlCode(generatedHtml);
      else setError("AI 未返回完整游戏代码，请重新生成");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "生成失败，请重试");
      if (!answer.trim()) setMessages((current) => current.slice(0, -2));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function generateGame() {
    if (!idea.name.trim() || !idea.rule.trim()) {
      setError("请先填写游戏名称和核心规则");
      setPhase("ideation");
      return;
    }
    setPhase("create");
    void askAi(gamePrompt(idea), true);
  }

  function sendChange() {
    const prompt = input.trim();
    if (!prompt) return;
    setInput("");
    void askAi(prompt, false);
  }

  function downloadGame() {
    if (!htmlCode) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([htmlCode], { type: "text/html;charset=utf-8" }));
    link.download = `${(idea.name.trim() || "我的游戏").replace(/[\\/:*?"<>|]/g, "-")}.html`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
  }

  async function signOut() {
    try {
      const response = await fetch("/api/guest/auth", { method: "DELETE" });
      if (!response.ok) throw new Error();
      window.location.replace("/login");
    } catch { setError("退出失败，请重试。"); }
  }

  function clearGuestGame() {
    if (!window.confirm("清空此账号在当前浏览器中的构思、对话和游戏代码？")) return;
    localStorage.removeItem(storageKey);
    setPhase("ideation");
    setIdea(EMPTY_IDEA);
    setMessages([]);
    setHtmlCode("");
    setInput("");
    setError("");
  }

  return (
    <div className="vibe-surface min-h-screen">
      <header className="border-b border-[#d8e2f0] bg-white/95">
        <div className="mx-auto flex min-h-16 max-w-[1500px] items-center justify-between gap-3 px-4 sm:px-7">
          <div className="flex items-center gap-3 font-semibold"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--accent)] text-white"><Gamepad2 className="h-5 w-5" /></span>AI 游戏创作课堂 <span className="rounded-full bg-[#e5f2ff] px-3 py-1 text-sm text-[#1d5c89]">访客体验</span></div>
          <button type="button" disabled={busy} onClick={signOut} className="rounded-lg border border-[#cbdbe8] px-3 py-2 text-sm font-medium hover:bg-[#edf3ff]">退出访客</button>
        </div>
      </header>
      <main className="guest-workspace workshop-sheet mx-auto max-w-[1500px] px-4 py-6 sm:px-7">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div><h1 className="vibe-page-title mb-0">制作你的网页游戏</h1><p className="mt-1 text-sm text-[#4d5d79]">草稿保存在此浏览器。生成和修改共用每天 {GUEST_DAILY_LIMIT} 次额度，北京时间零点更新。</p></div>
          <button type="button" onClick={clearGuestGame} disabled={!loaded || busy} className="flex items-center gap-2 rounded-lg border border-[#cbdbe8] bg-white px-3 py-2 text-sm font-medium hover:bg-[#edf3ff] disabled:opacity-50"><RotateCcw className="h-4 w-4" />重新开始</button>
        </div>

        <div className="mb-5 flex w-fit gap-1 rounded-xl border border-[#d8e2f0] bg-white p-1" role="tablist" aria-label="访客体验阶段">
          <button type="button" role="tab" disabled={!loaded} aria-selected={phase === "ideation"} onClick={() => setPhase("ideation")} className={`flex min-w-32 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-semibold ${phase === "ideation" ? "bg-[var(--accent)] text-white" : "text-[#4d5d79] hover:bg-[#edf3ff]"}`}><Lightbulb className="h-4 w-4" />构思</button>
          <button type="button" role="tab" disabled={!loaded} aria-selected={phase === "create"} onClick={() => setPhase("create")} className={`flex min-w-32 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-semibold ${phase === "create" ? "bg-[var(--accent)] text-white" : "text-[#4d5d79] hover:bg-[#edf3ff]"}`}><Sparkles className="h-4 w-4" />创作</button>
        </div>

        {error && <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-700" role="alert">{error}</div>}

        {phase === "ideation" ? (
          <section className="guest-form rounded-xl border border-[#d8e2f0] bg-white p-5 shadow-sm sm:p-7" aria-label="游戏构思">
            <div className="mb-6"><h2 className="text-xl font-bold">先想好游戏怎么玩</h2><p className="mt-1 text-[#4d5d79]">确定名称和核心规则，AI 就能帮你制作可试玩的基础版。</p></div>
            <fieldset disabled={!loaded} aria-label="游戏构思内容" className="m-0 grid min-w-0 gap-5 border-0 p-0 lg:grid-cols-2">
              <label className="block font-medium">游戏名称 <input className="guest-input mt-2" value={idea.name} maxLength={60} onChange={(event) => updateIdea("name", event.target.value)} placeholder="例如：星星大冒险" /></label>
              <div><p className="font-medium">游戏类型</p><div className="mt-2 flex flex-wrap gap-2">{GAME_TYPES.map((type) => <button type="button" key={type} onClick={() => updateIdea("type", type)} className={`rounded-full border px-4 py-2 ${idea.type === type ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[#cbdbe8] bg-white hover:bg-[#edf3ff]"}`}>{type}</button>)}</div></div>
              <label className="block font-medium lg:col-span-2">核心规则 <textarea className="guest-input mt-2 min-h-28 resize-y" value={idea.rule} maxLength={1000} onChange={(event) => updateIdea("rule", event.target.value)} placeholder="玩家做什么？怎样得分或过关？" /></label>
              <label className="block font-medium">主角或角色 <input className="guest-input mt-2" value={idea.character} maxLength={120} onChange={(event) => updateIdea("character", event.target.value)} placeholder="例如：会跳跃的小猫" /></label>
              <label className="block font-medium">游戏场景 <input className="guest-input mt-2" value={idea.world} maxLength={120} onChange={(event) => updateIdea("world", event.target.value)} placeholder="例如：星空中的平台" /></label>
            </fieldset>
            <button type="button" onClick={generateGame} disabled={busy || !idea.name.trim() || !idea.rule.trim()} className="mt-7 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-6 font-semibold text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50">{busy ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}让 AI 制作游戏</button>
          </section>
        ) : (
          <div className="guest-panels grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-[#d8e2f0] bg-white shadow-sm" aria-label="AI 游戏创作对话">
              <div className="border-b border-[#e1eaf1] px-5 py-4"><h2 className="text-lg font-bold">与小智老师创作</h2><p className="mt-1 text-sm text-[#4d5d79]">{idea.name || "先在构思页填写游戏想法"}{idea.type ? ` · ${idea.type}` : ""}</p></div>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
                {messages.length === 0 && <div className="rounded-xl bg-[#edf3ff] p-4 text-[#45647d]">{idea.name.trim() && idea.rule.trim() ? "点击下方“生成游戏”开始创作。" : "先完成构思，再点击“让 AI 制作游戏”。"}</div>}
                {messages.map((message, index) => <div key={index} className={`max-w-[92%] rounded-2xl px-4 py-3 leading-7 ${message.role === "user" ? "ml-auto bg-[var(--accent)] text-white" : "border border-[#d8e2f0] bg-[#f5f9fc]"}`}><span className="mb-1 block text-sm font-semibold">{message.role === "user" ? "我" : "小智老师"}</span>{visibleMessage(message.content) || (busy && index === messages.length - 1 ? "正在制作游戏…" : "")}</div>)}
                <div ref={bottomRef} />
              </div>
              <div className="border-t border-[#e1eaf1] p-4"><label className="sr-only" htmlFor="guest-change">告诉 AI 想怎样修改</label><textarea id="guest-change" className="guest-input min-h-24 resize-y" value={input} maxLength={2000} onChange={(event) => setInput(event.target.value)} placeholder="例如：把主角改成小猫，碰到星星就加分" /><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={sendChange} disabled={busy || !htmlCode || !input.trim()} className="rounded-xl bg-[var(--accent)] px-5 py-2.5 font-semibold text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50">{busy ? "生成中…" : "发送修改"}</button><button type="button" onClick={generateGame} disabled={busy || !idea.name.trim() || !idea.rule.trim()} className="rounded-xl border border-[#cbdbe8] px-5 py-2.5 font-semibold hover:bg-[#edf3ff] disabled:opacity-50">{htmlCode ? "重新生成" : "生成游戏"}</button></div></div>
            </section>
            <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-[#d8e2f0] bg-white shadow-sm" aria-label="游戏试玩预览">
              <div className="flex items-center justify-between gap-3 border-b border-[#e1eaf1] px-5 py-4"><div className="flex items-center gap-2"><WindowDots /><h2 className="text-lg font-bold">游戏试玩</h2></div><button type="button" onClick={downloadGame} disabled={!htmlCode} className="rounded-lg border border-[#cbdbe8] px-3 py-2 text-sm font-medium hover:bg-[#edf3ff] disabled:opacity-50">下载 HTML</button></div>
              {htmlCode ? <iframe title="游客生成的网页游戏" sandbox="allow-scripts allow-pointer-lock" referrerPolicy="no-referrer" srcDoc={htmlCode} className="min-h-0 flex-1 bg-white" /> : <div className="grid min-h-0 flex-1 place-items-center bg-[#edf4ff] p-8 text-center text-[#4d5d79]"><div><Gamepad2 className="mx-auto mb-3 h-12 w-12" /><p>生成后在这里试玩你的游戏</p></div></div>}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
