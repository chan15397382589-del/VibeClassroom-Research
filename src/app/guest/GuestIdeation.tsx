import { Download, Gamepad2, MapPin, Plus, Sparkles, UserRound, X } from "lucide-react";
import { GameWindowBar } from "@/components/GameWindowBar";
import type { Artwork, GameIdea } from "./guest-draft";
import { GUEST_IMAGE_DAILY_LIMIT, GUEST_IMAGE_PROMPT_MAX } from "@/lib/guest-policy";

const TYPES = ["跑酷", "躲避", "接物", "迷宫", "闯关"];

export default function GuestIdeation({ idea, disabled, update, onContinue, artwork, selectedArt, image, imageFailed, drawing,
  prompt, onPrompt, onDraw, onSelect }: {
  idea: GameIdea; disabled: boolean; update: (field: keyof GameIdea, value: string) => void; onContinue: () => void;
  artwork: Artwork[]; selectedArt?: string; image: string; imageFailed: boolean; drawing: boolean;
  prompt: string; onPrompt: (text: string) => void; onDraw: () => void; onSelect: (id: string) => void;
}) {
  const selected = artwork.find(a => a.id === selectedArt);
  const rules = idea.rule.split("\n");
  return (
    <div className="idea-panels grid grid-cols-[minmax(290px,.64fr)_minmax(0,1fr)] gap-4 max-lg:grid-cols-1">
      <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white" aria-label="个人设计">
        <fieldset disabled={disabled} className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto p-4">
          <label className="block font-bold">游戏名称
            <input className="guest-input mt-1" value={idea.name} maxLength={60} placeholder="给游戏取个名字" onChange={e => update("name", e.target.value)} />
          </label>
          <div>
            <h2 className="mb-2 font-bold">游戏规则</h2>
            {rules.map((rule, i) => (
              <div key={i} className="mb-2 flex items-center gap-2">
                <span className="rule-number">{i + 1}</span>
                <input aria-label={`游戏规则 ${i + 1}`} className="input-field flex-1" value={rule}
                  maxLength={Math.max(rule.length, 1000 - idea.rule.length + rule.length)} placeholder="玩家做什么？怎样得分或过关？"
                  onChange={e => update("rule", rules.map((r, j) => j === i ? e.target.value : r).join("\n"))} />
                {rules.length > 1 && <button className="btn-secondary" aria-label={`移除规则 ${i + 1}`} onClick={() => update("rule", rules.filter((_, j) => j !== i).join("\n"))}><X size={14} /></button>}
              </div>
            ))}
            <button className="btn-secondary w-full border-dashed" disabled={idea.rule.length >= 1000 || !rules.at(-1)?.trim()} onClick={() => update("rule", idea.rule + "\n")}><Plus size={15} />添加规则</button>
          </div>
          <div className="space-y-2 border-y border-zinc-200 py-3">
            <label className="block font-bold" htmlFor="guest-image-prompt">AI 生图助手</label>
            <textarea id="guest-image-prompt" aria-label="游戏画面描述" value={prompt} maxLength={GUEST_IMAGE_PROMPT_MAX}
              onChange={e => onPrompt(e.target.value)} rows={2} className="guest-input w-full resize-none"
              placeholder="例如：蓝色夜空下，一只小猫在屋顶接星星" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-600">每个访客账号每天可生图 {GUEST_IMAGE_DAILY_LIMIT} 次</span>
              <button type="button" className="btn-primary" disabled={disabled || !prompt.trim()} onClick={onDraw}>
                <Sparkles size={16} />{drawing ? "正在生图…" : "生成图片"}
              </button>
            </div>
          </div>
          <label className="block font-bold">游戏类型
            <select className="guest-input mt-1" value={idea.type} onChange={e => update("type", e.target.value)}>
              <option value="">自选类型</option>
              {idea.type && !TYPES.includes(idea.type) && <option>{idea.type}</option>}
              {TYPES.map(type => <option key={type}>{type}</option>)}
            </select>
          </label>
          <label className="block font-bold">主角或角色
            <input className="guest-input mt-1" value={idea.character} maxLength={120} placeholder="例如：会跳跃的小猫" onChange={e => update("character", e.target.value)} />
          </label>
          <label className="block font-bold">游戏场景
            <input className="guest-input mt-1" value={idea.world} maxLength={120} placeholder="例如：星空中的平台" onChange={e => update("world", e.target.value)} />
          </label>
        </fieldset>
        <div className="shrink-0 border-t p-3"><button className="btn-primary w-full" disabled={disabled || !idea.name.trim() || !idea.rule.trim()} onClick={onContinue}>保存并进入游戏设计</button></div>
      </section>
      <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white" aria-label="构思预览">
        <GameWindowBar title="构思预览" />
        {artwork.length > 0 && <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2">
          <select className="input-field min-w-0 flex-1" aria-label="用于游戏的画面" value={selectedArt || ""} disabled={disabled} onChange={e => onSelect(e.target.value)}>
            <option value="">只用文字构思</option>
            {artwork.map((a, i) => <option key={a.id} value={a.id}>画面 {i + 1} · {a.prompt.slice(0, 32)}</option>)}
          </select>
          {image && <a className="btn-secondary" href={image} download={`${(idea.name || "游戏画面").replace(/[\\/:*?"<>|]/g, "-")}.png`}><Download size={15} />下载 PNG</a>}
        </div>}
        {drawing && <p role="status" className="shrink-0 px-3 py-2 text-sm">正在绘制游戏画面，请稍候…</p>}
        {selected ? <figure className="m-3 flex min-h-0 flex-1 flex-col gap-2 overflow-auto">
          {image ? <img src={image} alt={selected.prompt} className="min-h-20 w-full flex-1 rounded-lg bg-slate-50 object-contain" />
            : <p role="status">{imageFailed ? "本机无法读取这张图，可以选择其他画面或重新生成。" : "正在读取画面…"}</p>}
          <figcaption className="max-h-16 shrink-0 overflow-auto break-words text-sm text-slate-600">{selected.prompt}</figcaption>
        </figure> : (
        <div className="m-3 min-h-0 flex-1 overflow-y-auto rounded-lg bg-slate-50 p-4 sm:p-6">
          <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-3 break-words">
            <Gamepad2 size={34} className="shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-xl font-bold">{idea.name || "我的游戏"}</h2>
            {idea.type && <p className="text-sm">{idea.type}</p>}
            {idea.rule.trim() ? <ol className="list-decimal space-y-1 pl-5">{rules.filter(r => r.trim()).map((r, i) => <li key={i}>{r}</li>)}</ol>
              : <p className="text-sm text-slate-600">写下规则后，可以在这里查看游戏的玩法。</p>}
            {idea.character && <p className="flex items-center gap-2"><UserRound size={16} className="shrink-0" />{idea.character}</p>}
            {idea.world && <p className="flex items-center gap-2"><MapPin size={16} className="shrink-0" />{idea.world}</p>}
          </div>
        </div>)}
      </section>
    </div>
  );
}
