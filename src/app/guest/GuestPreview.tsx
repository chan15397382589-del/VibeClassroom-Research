import { Code2, Download, Gamepad2, Play } from "lucide-react";
import { GameWindowBar } from "@/components/GameWindowBar";

export type PreviewMode = "code" | "game" | "play";

export default function GuestPreview({ html, playableHtml, missingImage, mode, setMode, onDownload }: {
  html: string; playableHtml: string; missingImage: boolean; mode: PreviewMode; setMode: (value: PreviewMode) => void; onDownload: () => void;
}) {
  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white" aria-label="游戏预览">
      <GameWindowBar title="游戏预览" />
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          <button className={`rounded-md px-3 py-1 text-sm ${mode === "code" ? "bg-white font-bold" : ""}`} aria-pressed={mode === "code"} onClick={() => setMode("code")}>代码</button>
          <button className={`rounded-md px-3 py-1 text-sm ${mode !== "code" ? "bg-white font-bold" : ""}`} aria-pressed={mode !== "code"} onClick={() => setMode("game")}>游戏</button>
        </div>
        <button className="btn-secondary ml-auto" disabled={!playableHtml} onClick={onDownload}><Download size={15} />下载 HTML</button>
      </div>
      <div className="min-h-0 flex-1 p-2">
        {mode === "code" && html ? <pre aria-label="游戏源代码" className="h-full overflow-auto rounded-lg bg-slate-900 p-4 text-xs leading-5 text-slate-100"><code>{html}</code></pre>
          : html && !playableHtml ? <p role="status">{missingImage ? "此游戏引用的本机图片无法读取，请重新选择画面并生成游戏。" : "正在载入游戏画面…"}</p>
          : mode === "play" && playableHtml ? <iframe title="我的游戏试玩" sandbox="allow-scripts allow-pointer-lock" referrerPolicy="no-referrer" srcDoc={playableHtml} className="h-full w-full rounded-lg border-0" />
          : <div className="game-empty h-full rounded-lg">
              {html ? <button className="btn-primary" onClick={() => setMode("play")}><Play size={16} />开始试玩</button>
                : <div>{mode === "code" ? <Code2 size={38} /> : <Gamepad2 size={38} />}<p>{mode === "code" ? "生成游戏后在这里查看代码" : "生成游戏后在这里试玩"}</p></div>}
            </div>}
      </div>
    </section>
  );
}
