"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Bot, Check, Gamepad2, Lightbulb, LogOut, Plus, RotateCcw, UserRound } from "lucide-react";
import XiaozhiAvatar from "@/components/XiaozhiAvatar";
import { GUEST_DAILY_LIMIT } from "@/lib/guest-policy";
import { ART_FILE, clearGuestImages, saveGuestImage, useGuestImage } from "./guest-images";
import GuestIdeation from "./GuestIdeation";
import { describeRules, type DrawingMode } from "@/lib/drawing-request";
import { drawingReference, pngDataUrl } from "@/lib/drawing-reference";
import GuestArtworkHistory from "./GuestArtworkHistory";
import GuestPreview, { type PreviewMode } from "./GuestPreview";
import { EMPTY_IDEA, readDraft, savedDraft, visibleMessage, type ChatMessage, type Draft, type GameIdea, type Phase } from "./guest-draft";

const PHASES = [
  { id: "ideation", label: "游戏构思", short: "构思", Icon: Lightbulb },
  { id: "create", label: "游戏设计", short: "创作", Icon: Gamepad2 },
] as const;

function draftTitle(draft: Draft) {
  return draft.idea.name.trim() || draft.messages.find(m => m.role === "user")?.content || "新对话";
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
  const [draft, setDraft] = useState<Draft>({ id: "current", idea: EMPTY_IDEA, messages: [], htmlCode: "" });
  const { idea, messages, htmlCode } = draft;
  const [history, setHistory] = useState<Draft[]>([]);
  const [mode, setMode] = useState<PreviewMode>("code");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState("");
  const [temporaryImages, setTemporaryImages] = useState<Record<string, string>>({});
  const selected = draft.artwork?.find(a => a.id === draft.selectedArt);
  const selectedImage = useGuestImage(guestId, selected?.id, temporaryImages[selected?.id || ""]);
  const gameImage = useGuestImage(guestId, draft.gameArt, temporaryImages[draft.gameArt || ""]);
  const playableHtml = useMemo(() => {
    if (!draft.gameArt || !htmlCode.includes(ART_FILE)) return htmlCode;
    return gameImage.url ? htmlCode.replaceAll("./" + ART_FILE, ART_FILE).replaceAll(ART_FILE, gameImage.url) : "";
  }, [htmlCode, draft.gameArt, gameImage.url]);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const protectSavedData = useRef(false);
  const busyRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const state = JSON.parse(saved);
        if (!state || typeof state !== "object" || Array.isArray(state)) throw Error();
        if (state.phase === "ideation" || state.phase === "create") setPhase(state.phase);
        setDraft(readDraft(state));
        if (Array.isArray(state.history)) setHistory(state.history.filter((d: Draft) => d && typeof d.id === "string").map(readDraft));
      }
    } catch {
      protectSavedData.current = true;
      setSaveError("无法读取本机草稿。当前修改仅在本页保留，可下载游戏。");
    }
    setLoaded(true);
  }, [storageKey]);

  useEffect(() => {
    if (!loaded || busy || protectSavedData.current) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ...savedDraft(draft), phase, history }));
      setSaveError("");
    } catch { setSaveError("浏览器未能保存草稿。请先下载当前游戏，再离开页面。"); }
  }, [loaded, busy, phase, draft, history, storageKey]);

  useEffect(() => {
    const log = bottomRef.current?.parentElement;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, phase]);

  function updateIdea(field: keyof GameIdea, value: string) {
    setDraft(current => ({ ...current, idea: { ...current.idea, [field]: value } }));
  }

  function selectDraft(next: Draft, nextMode: PreviewMode) {
    if (busyRef.current) return;
    if (next.id !== draft.id) {
      const others = history.filter(d => d.id !== next.id);
      if (draft.messages.length || draft.htmlCode || draft.artwork?.length || draft.imagePrompt || Object.values(draft.idea).some(Boolean)) others.unshift(savedDraft(draft));
      setHistory(others);
      setDraft(next);
      setInput("");
    }
    setError("");
    setMode(nextMode);
  }

  function setMessages(update: (previous: ChatMessage[]) => ChatMessage[]) {
    setDraft(current => ({ ...current, messages: update(current.messages) }));
  }

  async function drawImage(mode: DrawingMode) {
    const rules = idea.rule.split("\n").map(r => r.trim()).filter(Boolean);
    const prompt = mode === "rules" ? describeRules(idea.name, rules) : draft.imagePrompt?.trim();
    if (mode === "rules" && (!idea.name.trim() || !rules.length)) return;
    if (mode === "edit" && !selectedImage.url) { setError("当前画面尚未载入，请重新选择画面后再试。"); return; }
    if (!prompt || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setDrawing(true);
    setPendingPrompt(prompt);
    setError("");
    try {
      const response = await fetch("/api/guest/image", {
        method: "POST", headers: { "Content-Type": "application/json", "X-Guest-Workspace": guestId },
        body: JSON.stringify({ mode, name: idea.name, rules, prompt: mode === "rules" ? "" : prompt,
          reference: mode === "edit" ? await drawingReference(selectedImage.url) : undefined }),
      });
      if (response.status === 409) { window.location.replace("/guest"); return; }
      if (response.status === 401) { window.location.replace("/login/guest"); return; }
      if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        throw new Error(typeof detail.error === "string" ? detail.error : "图片生成失败，请稍后重试。");
      }
      const blob = await response.blob();
      if (blob.type !== "image/png" || !blob.size) throw new Error("生图服务没有返回 PNG 图片。");
      const url = await pngDataUrl(blob);
      const id = crypto.randomUUID();
      try { await saveGuestImage(guestId, id, url); }
      catch { setTemporaryImages(current => ({ ...current, [id]: url })); }
      setDraft(current => ({ ...current, imagePrompt: mode === "rules" ? current.imagePrompt : "", selectedArt: id, artwork: [...(current.artwork || []), { id, prompt }] }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "生图失败，请重试。"); }
    finally {
      busyRef.current = false;
      setBusy(false);
      setDrawing(false);
    }
  }

  async function askAi(prompt: string, generate: boolean) {
    if (busyRef.current || !prompt.trim()) return;
    if (selected && !selectedImage.url) {
      setError(selectedImage.failed ? "构思画面无法读取，请先在游戏构思中重新选择。" : "正在读取所选画面，请稍候。");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setError("");
    const history: ChatMessage[] = messages.filter((m) => m.content.trim()).slice(-10).map((m) => ({
      role: m.role,
      content: visibleMessage(m.content).slice(0, 4_000) || "已生成游戏代码",
    }));
    const artworkHint = selected && selectedImage.url
      ? `\n使用我选择的游戏画面（${selected.prompt}）。请在游戏中用相对文件名 ${ART_FILE} 引用这张场景图，平台会嵌入 PNG。`
      : draft.gameArt ? "\n这次使用文字构思，请移除旧的场景图引用。" : "";
    const requestMessages = [...history, { role: "user" as const, content: prompt.slice(0, 4_000 - artworkHint.length) + artworkHint }];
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
                const content = answer;
                setMessages((current) => {
                  const next = [...current];
                  next[next.length - 1] = { role: "assistant", content };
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
      if (generatedHtml) {
        const gameArt = generatedHtml.includes(ART_FILE) ? (selectedImage.url ? selected?.id : draft.gameArt) : undefined;
        setDraft(current => ({ ...current, htmlCode: generatedHtml, gameArt }));
        setMode("game");
      }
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
    if (!prompt || busyRef.current) return;
    if (!selected || selectedImage.url) setInput("");
    void askAi(prompt, !htmlCode);
  }

  function downloadGame() {
    if (!playableHtml) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([playableHtml], { type: "text/html;charset=utf-8" }));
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

  async function clearGuestGame() {
    if (busyRef.current || !window.confirm("清空此访客账号在当前浏览器中的全部构思、图片、对话和游戏？")) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await clearGuestImages(guestId);
    } catch {
      if ([draft, ...history].some(d => d.artwork?.some(a => !temporaryImages[a.id]))) {
        setError("浏览器未能清空本机图片，请重试。");
        return;
      }
    } finally { busyRef.current = false; setBusy(false); }
    setTemporaryImages({});
    protectSavedData.current = false;
    setHistory([]);
    setDraft(readDraft({}));
    setPhase("ideation");
    setMode("code");
    setInput("");
    setError("");
  }

  const drafts = [draft, ...history];
  const games = drafts.filter(item => item.htmlCode);
  const storageNotice = "草稿保存在本浏览器。生成与修改共用每天 " + GUEST_DAILY_LIMIT + " 次额度。";

  return (
    <div className="vibe-surface min-h-screen">
      <header className="codex-topbar">
        <div className="student-topbar">
          <div className="vibe-brand"><span className="codex-brand-mark"><Gamepad2 size={21} aria-hidden="true" /></span><span>AI 游戏创作课堂</span></div>
          <nav className="student-nav classroom-tabs" aria-label="访客学习模块">
            {PHASES.map(({ id, label, short, Icon }) => (
              <button key={id} aria-label={label} disabled={!loaded || drawing} aria-current={phase === id ? "page" : undefined}
                onClick={() => setPhase(id)}>
                <Icon size={18} aria-hidden="true" /><span className="module-label">{label}</span><span className="module-label-short">{short}</span>
                {phase === id ? <Check className="choice-cue" aria-hidden="true" /> : <ArrowRight className="choice-cue" aria-hidden="true" />}
              </button>
            ))}
          </nav>
          <div className="student-tools">
            <span className="student-name"><UserRound size={16} />访客</span>
            <button className="btn-secondary" disabled={busy || !loaded} onClick={clearGuestGame}><RotateCcw size={15} />清空草稿</button>
            <button className="btn-secondary" disabled={busy} onClick={signOut}><LogOut size={16} />退出</button>
          </div>
        </div>
      </header>
      <main className="codex-page student-workspace workshop-sheet" data-module={phase}>
        <h1 className="vibe-page-title">{phase === "ideation" ? "游戏构思" : "游戏设计"}</h1>
        {(error || saveError) && <p role="alert" style={{ flex: "none" }} className="mb-2 max-h-16 overflow-auto rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{[error, saveError].filter(Boolean).join(" ")}</p>}
        {selected && temporaryImages[selected.id] && <p role="alert" style={{ flex: "none" }} className="px-3 py-1 text-sm">浏览器未能保存这张画面，请在离开前下载 PNG。</p>}
        {phase === "ideation" ? (
          <GuestIdeation guestId={guestId} temporaryImages={temporaryImages} idea={idea} disabled={!loaded || busy} update={updateIdea} onContinue={() => { setError(""); setPhase("create"); }}
            artwork={draft.artwork || []} selectedArt={selected?.id} image={selectedImage.url} imageFailed={selectedImage.failed}
            drawing={drawing} pendingPrompt={pendingPrompt} prompt={draft.imagePrompt || ""} onPrompt={imagePrompt => setDraft(current => ({ ...current, imagePrompt }))}
            onDraw={drawImage} onSelect={id => setDraft(current => ({ ...current, selectedArt: id || undefined }))} />
        ) : (
          <div className="create-workspace grid grid-cols-[minmax(148px,.46fr)_minmax(0,1fr)_minmax(0,1.25fr)] gap-3 max-lg:grid-cols-1">
            <aside className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white" aria-label="本机历史">
              <div className="flex items-center justify-between gap-1 border-b px-3 py-2">
                <h2 className="text-sm font-bold">我的对话</h2>
                <button className="inline-flex items-center text-xs" disabled={!loaded || busy || (!messages.length && !htmlCode)}
                  onClick={() => selectDraft(readDraft({ idea, selectedArt: draft.selectedArt, artwork: draft.artwork, imagePrompt: draft.imagePrompt }), "code")}><Plus size={14} />新对话</button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {drafts.map(item => <button key={item.id} disabled={busy} aria-current={draft.id === item.id ? "true" : undefined}
                  onClick={() => selectDraft(item, "code")} className={`block w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-slate-100 ${draft.id === item.id ? "bg-indigo-50 font-bold" : ""}`}>
                  <span className="block truncate">{draftTitle(item)}</span>
                  {item.messages.length > 0 && <span className="block truncate text-xs font-normal text-slate-600">{item.messages.find(m => m.role === "user")?.content}</span>}
                </button>)}
              </div>
              <div className="border-t" />
              <h2 className="px-3 py-2 text-sm font-bold">已生成的游戏</h2>
              <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
                {games.length ? games.map(item => <button key={item.id} disabled={busy} onClick={() => selectDraft(item, "game")}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-slate-100"><Gamepad2 size={15} className="shrink-0" /><span className="truncate">{draftTitle(item)}</span></button>)
                  : <p className="px-2 text-xs text-slate-500">还没有生成游戏</p>}
              </div>
            </aside>
            <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white" aria-label="AI 游戏创作对话">
              <div className="workspace-panel-heading flex min-h-[52px] items-center gap-2 px-3 py-2">
                <Bot size={22} className="shrink-0" /><h2 className="shrink-0 font-bold">小智老师</h2>
                {idea.name && <span className="truncate text-xs">{idea.name}</span>}
                <button className="btn-secondary ml-auto shrink-0" disabled={!loaded || busy || !idea.name.trim() || !idea.rule.trim()} onClick={generateGame}>自动生成</button>
              </div>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" role="log" aria-label="对话内容">
                {!!draft.artwork?.length && <div className="flex justify-start">
                  <div className="min-w-0 max-w-[85%] space-y-2 rounded-2xl rounded-bl-md border border-indigo-200 bg-indigo-50 p-3">
                    <h3 className="text-sm font-bold text-indigo-700">你在构思阶段的设计</h3>
                    <div className="flex gap-2 overflow-x-auto pb-1" aria-label="选择游戏画面">
                      <GuestArtworkHistory guestId={guestId} artwork={draft.artwork} selectedArt={selected?.id} disabled={busy}
                        temporaryImages={temporaryImages} onSelect={id => setDraft(current => ({ ...current, selectedArt: id }))} />
                    </div>
                    {selected && selectedImage.url && <figure>
                      <img src={selectedImage.url} alt={selected.prompt} className="max-h-52 w-full max-w-sm rounded-lg border border-indigo-200 object-contain" />
                      <figcaption className="mt-1 break-words text-xs text-slate-600">{selected.prompt}</figcaption>
                    </figure>}
                  </div>
                </div>}
                {!messages.length && <p className="text-sm text-slate-600">告诉小智老师你想做什么游戏，或点击“自动生成”使用已保存的构思。</p>}
                {messages.map((message, index) => (
                  <div key={index} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                    {message.role === "assistant" && <div className="mr-2 h-12 w-12 shrink-0"><XiaozhiAvatar state={busy && index === messages.length - 1 ? "thinking" : "idle"} /></div>}
                    <div className={message.role === "user" ? "chat-bubble-user whitespace-pre-wrap" : "chat-bubble-ai max-w-[75%] whitespace-pre-wrap"}>
                      {message.role === "user" ? message.content : visibleMessage(message.content) || (busy ? "正在制作游戏…" : "")}
                    </div>
                  </div>
                ))}
                <div ref={bottomRef} />
              </div>
              <form className="shrink-0 border-t bg-zinc-50 p-3" onSubmit={e => { e.preventDefault(); sendChange(); }}>
                <div className="flex gap-2">
                  <input className="input-field flex-1" aria-label="给小智老师的消息" value={input} maxLength={2000} disabled={!loaded || busy}
                    placeholder={htmlCode ? "告诉小智老师，你想怎样修改游戏" : "描述你想制作的游戏"} onChange={e => setInput(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter" && (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229)) e.preventDefault(); }} />
                  <button className="btn-primary" disabled={!loaded || busy || !input.trim()}>发送</button>
                </div>
                <p className="mt-1 text-xs text-slate-600">{storageNotice}</p>
              </form>
            </section>
            <GuestPreview html={htmlCode} playableHtml={playableHtml} missingImage={gameImage.failed} mode={mode} setMode={setMode} onDownload={downloadGame} />
          </div>
        )}
      </main>
    </div>
  );
}
