import { useRef, useState } from "react";
import type { DrawingMode } from "@/lib/drawing-request";
import { ChevronDown, Download, Pencil } from "lucide-react";
import { ArtworkWindow, DrawingAssistant } from "@/components/IdeationDrawing";
import VoiceButton from "@/components/VoiceButton";
import type { Artwork, GameIdea } from "./guest-draft";
import GuestArtworkHistory from "./GuestArtworkHistory";
import { GUEST_COOLDOWN_SECONDS, GUEST_IMAGE_DAILY_LIMIT, GUEST_IMAGE_PROMPT_MAX } from "@/lib/guest-policy";

const TYPES = ["跑酷", "躲避", "接物", "迷宫", "闯关"];

export default function GuestIdeation({ guestId, temporaryImages, idea, disabled, update, onContinue, artwork, selectedArt,
  image, imageFailed, drawing, pendingPrompt, prompt, onPrompt, onDraw, onSelect }: {
  guestId: string; temporaryImages: Record<string, string>; idea: GameIdea; disabled: boolean;
  update: (field: keyof GameIdea, value: string) => void; onContinue: () => void;
  artwork: Artwork[]; selectedArt?: string; image: string; imageFailed: boolean; drawing: boolean;
  pendingPrompt: string; prompt: string; onPrompt: (text: string) => void; onDraw: (mode: DrawingMode) => void; onSelect: (id: string) => void;
}) {
  const [extras, setExtras] = useState(false);
  const [hint, setHint] = useState("");
  const promptInput = useRef<HTMLInputElement>(null);
  const selected = artwork.find(a => a.id === selectedArt);
  const rules = idea.rule.split("\n");
  while (rules.length < 3) rules.push("");

  function updateRule(index: number, value: string) {
    const available = Math.max(0, 1000 - rules.join("\n").length + rules[index].length);
    update("rule", rules.map((r, i) => i === index ? value.slice(0, available) : r).join("\n"));
  }
  function generate() {
    if (disabled) return;
    if (!prompt.trim()) {
      setHint(selected ? "请告诉我，你想怎样修改这张图。" : "请先描述你想画的游戏画面。");
      promptInput.current?.focus();
      return;
    }
    setHint("");
    onDraw(selected ? "edit" : "describe");
  }

  const messages = artwork.flatMap((art, i) => [
    { role: "user" as const, content: art.prompt },
    { role: "status" as const, content: `画面 ${i + 1} 已生成。` },
  ]);
  if (drawing) messages.push({ role: "user", content: pendingPrompt });
  return (
    <div className="idea-workspace flex flex-col">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1 rounded-lg border border-indigo-600 bg-indigo-600 px-4 py-2 text-sm font-medium text-white">
          <Pencil size={14} aria-hidden="true" />个人设计
        </span>
        <button type="button" aria-expanded={extras} aria-controls="guest-idea-options" onClick={() => setExtras(!extras)}
          className="inline-flex items-center gap-1 text-sm text-slate-600">类型、角色与场景<ChevronDown size={15} className={extras ? "rotate-180" : ""} /></button>
      </div>
      <div className="idea-panels grid flex-1 grid-cols-[minmax(290px,.64fr)_minmax(0,1fr)] gap-4 max-lg:grid-cols-1">
        <section className="flex min-h-0 flex-col overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-sm" aria-label="个人设计">
          <fieldset disabled={disabled} className="min-w-0 shrink-0 p-4 border-b border-gray-100">
            <div className="mb-3">
              <label htmlFor="guest-game-name" className="text-base font-bold text-gray-800 mb-1.5 block">游戏名称</label>
              <div className="flex gap-2">
                <input id="guest-game-name" value={idea.name} maxLength={60} placeholder="给游戏取个名字！" onChange={e => update("name", e.target.value)}
                  className="flex-1 px-3 py-2.5 border-2 border-gray-200 rounded-xl text-base focus:border-indigo-400 outline-none" />
                <VoiceButton onResult={text => update("name", (idea.name + text).slice(0, 60))} />
              </div>
            </div>
            <h3 className="mb-2 text-base font-bold text-gray-800">游戏规则</h3>
            {rules.map((rule, i) => <div key={i} className="mb-2 flex items-center gap-2">
              <span className="rule-number">{i + 1}</span>
              <input aria-label={`游戏规则 ${i + 1}`} value={rule} placeholder="如果...就..." onChange={e => updateRule(i, e.target.value)}
                className="flex-1 px-3 py-2 border-2 border-gray-200 rounded-xl text-sm focus:border-indigo-400 outline-none" />
              <VoiceButton onResult={text => updateRule(i, text)} size="sm" />
              {i >= 3 && <button type="button" aria-label={`移除规则 ${i + 1}`} onClick={() => update("rule", rules.filter((_, j) => j !== i).join("\n"))}>×</button>}
            </div>)}
            <button type="button" disabled={rules.join("\n").length >= 1000} onClick={() => update("rule", [...rules, ""].join("\n"))} className="btn-secondary mt-1 w-full border-dashed">添加规则</button>
            <div id="guest-idea-options" hidden={!extras}>
              <div className="mt-3 grid gap-2 border-t pt-3">
                <label>游戏类型<select className="guest-input" value={idea.type} onChange={e => update("type", e.target.value)}>
                  <option value="">自选类型</option>{idea.type && !TYPES.includes(idea.type) && <option>{idea.type}</option>}{TYPES.map(t => <option key={t}>{t}</option>)}
                </select></label>
                <label>主角或角色<input className="guest-input" value={idea.character} maxLength={120} onChange={e => update("character", e.target.value)} /></label>
                <label>游戏场景<input className="guest-input" value={idea.world} maxLength={120} onChange={e => update("world", e.target.value)} /></label>
              </div>
            </div>
          </fieldset>
          <DrawingAssistant messages={messages} drawing={drawing} disabled={disabled} inputRef={promptInput} prompt={prompt} hint={hint}
            editing={!!selected} rulesReady={!!idea.name.trim() && rules.some(r => !!r.trim())} onRules={() => { setHint(""); onDraw("rules"); }}
            maxLength={GUEST_IMAGE_PROMPT_MAX} description={`生成和修改共用每天 ${GUEST_IMAGE_DAILY_LIMIT} 次，两次间隔 ${GUEST_COOLDOWN_SECONDS} 秒`}
            onPrompt={text => { onPrompt(text.slice(0, GUEST_IMAGE_PROMPT_MAX)); setHint(""); }} onGenerate={generate} />
          <div className="shrink-0 p-3 border-t border-gray-100">
            <button type="button" className="btn-primary w-full" disabled={disabled || !idea.name.trim() || !idea.rule.trim()} onClick={onContinue}>保存并进入游戏设计</button>
          </div>
        </section>
        <ArtworkWindow src={image} alt={selected?.prompt || "AI生成的游戏画面"}
          status={selected ? (imageFailed ? "本机无法读取这张图，可选择其他版本。" : "正在读取画面…") : undefined}
          tools={<>
            {selected && <button type="button" className="btn-secondary" disabled={disabled} onClick={() => onSelect("")}>只用文字构思</button>}
            {image ? <a className="btn-secondary" href={image} download={`${(idea.name || "游戏画面").replace(/[\\/:*?"<>|]/g, "-")}.png`}><Download size={15} />下载 PNG</a>
              : <button type="button" disabled className="btn-secondary"><Download size={15} />下载 PNG</button>}
          </>}
          history={artwork.length > 0 && <GuestArtworkHistory guestId={guestId} artwork={artwork} temporaryImages={temporaryImages}
            disabled={disabled} selectedArt={selectedArt} onSelect={onSelect} />} />
      </div>
    </div>
  );
}
