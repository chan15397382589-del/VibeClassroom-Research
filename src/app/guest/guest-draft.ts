export type Phase = "ideation" | "create";
export type ChatMessage = { role: "user" | "assistant"; content: string };
export type GameIdea = { name: string; type: string; rule: string; character: string; world: string };
export type Artwork = { id: string; prompt: string };
export type Draft = {
  id: string; idea: GameIdea; messages: ChatMessage[]; htmlCode: string;
  artwork?: Artwork[]; selectedArt?: string; gameArt?: string; imagePrompt?: string;
};

export const EMPTY_IDEA: GameIdea = { name: "", type: "", rule: "", character: "", world: "" };

export function visibleMessage(content: string): string {
  const withoutCode = content.replace(/```html\s*[\s\S]*?(?:```|$)/gi, "\n[游戏代码已显示在预览窗口]\n");
  const htmlStart = withoutCode.search(/<!doctype html|<html[\s>]/i);
  return (htmlStart >= 0 ? withoutCode.slice(0, htmlStart) + "\n[游戏代码已显示在预览窗口]" : withoutCode).trim();
}

export function readDraft(value: Partial<Draft>): Draft {
  const idea = { ...EMPTY_IDEA };
  for (const key of Object.keys(idea) as (keyof GameIdea)[]) {
    const field = value.idea?.[key];
    if (typeof field === "string") idea[key] = field;
  }
  return {
    id: typeof value.id === "string" && value.id ? value.id : crypto.randomUUID(),
    idea,
    messages: Array.isArray(value.messages) ? value.messages.filter((m) =>
      m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string"
    ).slice(-20) : [],
    htmlCode: typeof value.htmlCode === "string" ? value.htmlCode : "",
    artwork: Array.isArray(value.artwork) ? value.artwork.filter(a => a && typeof a.id === "string" && typeof a.prompt === "string") : [],
    selectedArt: typeof value.selectedArt === "string" ? value.selectedArt : undefined,
    gameArt: typeof value.gameArt === "string" ? value.gameArt : undefined,
    imagePrompt: typeof value.imagePrompt === "string" ? value.imagePrompt : "",
  };
}

export function savedDraft(draft: Draft): Draft {
  return { ...draft, messages: draft.messages.slice(-20).map((m) => ({
    ...m, content: m.role === "assistant" ? visibleMessage(m.content) : m.content,
  })) };
}
