import { Image as ImageIcon } from "lucide-react";
import { useEffect, useRef, type ReactNode, type Ref } from "react";
import { GameWindowBar } from "./GameWindowBar";
import VoiceButton from "./VoiceButton";
import XiaozhiAvatar from "./XiaozhiAvatar";

type DrawingMessage = { role: "user" | "assistant" | "status"; content: string };

export function DrawingAssistant({ messages, drawing, prompt, onPrompt, onVoice, onGenerate, inputRef, hint,
  onRules, rulesReady, editing, disabled = false, maxLength, description = "先生成游戏画面，再说说你想怎么改" }: {
  messages: DrawingMessage[]; drawing: boolean; prompt: string; onPrompt: (text: string) => void;
  onVoice?: (text: string) => void; onGenerate: () => void; inputRef?: Ref<HTMLInputElement>;
  onRules: () => void; rulesReady: boolean; editing: boolean;
  hint?: string; disabled?: boolean; maxLength?: number; description?: string;
}) {
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages.length, drawing]);
  return (
    <section className="flex flex-1 flex-col min-h-[15rem]" aria-label="AI 生图助手">
      <div className="flex items-center gap-2 border-b border-zinc-200 bg-zinc-50 px-4 py-2.5">
        <div className="w-8 h-8 flex-shrink-0"><XiaozhiAvatar state={drawing ? "thinking" : "idle"} /></div>
        <div><h3 className="text-sm font-semibold text-zinc-800">AI 生图助手</h3><p className="text-xs text-zinc-500">{description}</p></div>
      </div>
      <div className="shrink-0 px-3 pt-2">
        <button type="button" className="btn-secondary w-full" onClick={onRules} disabled={disabled || drawing || !rulesReady}>根据规则生成图片</button>
      </div>
      <div ref={log} role="log" aria-label="生图记录" className="min-h-0 flex-1 overflow-y-auto p-3 space-y-2">
        {!messages.length && !drawing && <div className="py-6 text-center text-sm text-gray-400"><p className="mt-2">填写游戏名称和至少一条规则后即可生成画面。</p></div>}
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] break-words px-3 py-2 rounded-xl text-sm ${msg.role === "user" ? "bg-purple-500 text-white rounded-br-md" : "bg-gray-100 text-gray-700 rounded-bl-md"}`}>{msg.content}</div>
          </div>
        ))}
        {drawing && <p className="w-fit animate-pulse rounded-xl bg-gray-100 px-3 py-2 text-sm">生成中…</p>}
      </div>
      <fieldset className="min-w-0 border-t border-gray-100 p-3" disabled={disabled || drawing}>
        <div className="flex gap-2">
          <input ref={inputRef} aria-label={editing ? "画面修改要求" : "画面描述"} aria-describedby={hint ? "image-prompt-hint" : undefined} value={prompt} maxLength={maxLength}
            onChange={e => onPrompt(e.target.value)} placeholder={editing ? "想改哪里？例如：把背景改成夜晚" : "也可以直接描述你想画的游戏画面"}
            onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229) { e.preventDefault(); onGenerate(); } }}
            className="min-w-0 flex-1 px-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:border-purple-400 outline-none" />
          <VoiceButton size="sm" onResult={onVoice ?? onPrompt} />
          <button type="button" onClick={onGenerate} className="btn-primary shrink-0 disabled:bg-gray-200">{drawing ? "处理中…" : editing ? "修改图片" : "生成"}</button>
        </div>
        {hint && <p id="image-prompt-hint" role="status" className="mt-1 text-sm text-purple-700">{hint}</p>}
      </fieldset>
    </section>
  );
}

export function ArtworkWindow({ tools, src, alt, onImageError, status, history }: {
  tools: ReactNode; src?: string | null; alt: string; onImageError?: () => void; status?: string; history?: ReactNode;
}) {
  return (
    <section aria-label="游戏画面" className="flex min-h-0 flex-col overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
      <GameWindowBar title="游戏画面" />
      <div className="flex shrink-0 items-center justify-end gap-2 border-b border-zinc-100 px-3 py-2">{tools}</div>
      <div className="flex flex-1 items-center justify-center p-4 min-h-[5rem]">
        {src ? <img src={src} alt={alt} className="max-w-full max-h-full rounded-xl border border-gray-200 shadow-sm object-contain" onError={onImageError} />
          : <div className="game-empty self-stretch rounded-lg"><div><ImageIcon size={38} aria-hidden="true" /><p>{status || "用 AI 生图助手生成游戏画面"}</p></div></div>}
      </div>
      {history && <div className="shrink-0 px-4 py-3 border-t border-gray-100 bg-gray-50">
        <h4 className="text-xs font-bold text-gray-600 mb-2">历史版本</h4>
        <div className="flex gap-2 overflow-x-auto pb-1" aria-label="历史画面">{history}</div>
      </div>}
    </section>
  );
}
