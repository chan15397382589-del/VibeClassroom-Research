export type DrawingMode = "rules" | "describe" | "edit";

export function describeRules(name: string, rules: string[]) {
  return ["游戏名称：" + name.trim(), "游戏规则：", ...rules.map(r => r.trim()).filter(Boolean).map((r, i) => `${i + 1}. ${r}`)].join("\n");
}

export function drawingPrompt(input: Record<string, unknown>, limit: number) {
  const { mode = "describe", name = "", rules = [], prompt = "" } = input;
  if (mode !== "rules" && mode !== "describe" && mode !== "edit") throw Error("不支持的生图操作。");
  if (typeof name !== "string" || name.length > 500 || !Array.isArray(rules) || !rules.every(r => typeof r === "string") ||
      rules.join("\n").length > 12000 || typeof prompt !== "string" || prompt.length > limit) throw Error("画面描述或规则格式有误，或内容过长。");
  if (mode === "rules" && (!name.trim() || !rules.some(r => r.trim()))) throw Error("请先填写游戏名称和至少一条规则。");
  if (mode !== "rules" && !prompt.trim()) throw Error(mode === "edit" ? "请填写想修改的内容。" : "请填写画面描述。");
  const brief = name.trim() || rules.some(r => r.trim()) ? describeRules(name, rules) : "";
  return [mode === "edit" ? "根据修改要求编辑提供的原图。保留未要求改变的角色、构图和画风。" :
    "绘制适合儿童的二维网页游戏场景，用画面呈现角色、目标和玩法。避免在图中抄写规则或绘制界面。",
    brief, mode === "rules" ? "" : (mode === "edit" ? "修改要求：" : "画面想法：") + prompt.trim()].filter(Boolean).join("\n");
}

export const MAX_REFERENCE_CHARS = 3_900_000;
