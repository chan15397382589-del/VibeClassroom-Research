import "server-only";
import { supabaseAdmin } from "./deepseek";

type Entry = { url: string; prompt: string };
export function previousArtwork(reason: string | null, currentImage: string | null) {
  let info: Record<string, unknown> = {};
  if (reason) {
    try {
      const value = JSON.parse(reason);
      info = value && typeof value === "object" && !Array.isArray(value) ? value : { legacy_reason: reason };
    } catch { info = { legacy_reason: reason }; }
  }
  const history: Entry[] = Array.isArray(info.image_history)
    ? info.image_history.filter((e): e is Entry => !!e && typeof e.url === "string" && !!e.url) : [];
  if (currentImage && !history.some(e => e.url === currentImage)) {
    history.push({ url: currentImage, prompt: typeof info.ai_prompt === "string" ? info.ai_prompt : "设计图" });
  }
  return { info, history };
}

// Transport one image per request; keep the existing exportable task and history format.
export async function saveStudentArtwork(userId: string, form: FormData) {
  const meta = form.get("design");
  if (typeof meta !== "string" || meta.length > 60000) return Response.json({ error: "构思内容无效。" }, { status: 400 });
  let design;
  try { design = JSON.parse(meta); } catch { return Response.json({ error: "构思格式无效。" }, { status: 400 }); }
  if (!design || typeof design.name !== "string" || design.name.length > 500 || typeof design.prompt !== "string" ||
    design.prompt.length > 20000 || !Array.isArray(design.rules) || !design.rules.every((r: unknown) => typeof r === "string") ||
    design.rules.join("\n").length > 12000 || typeof design.gameType !== "string" || design.gameType.length > 500) {
    return Response.json({ error: "构思内容过长或格式无效。" }, { status: 400 });
  }
  const image = form.get("image");
  let url = "";
  if (typeof image === "string") {
    if (image && (!/^https?:\/\//i.test(image) || image.length > 8192)) return Response.json({ error: "画面地址无效。" }, { status: 400 });
    url = image;
  } else if (image) {
    if (!["image/png", "image/webp", "image/jpeg"].includes(image.type) || !image.size || image.size > 4400000) {
      return Response.json({ error: "画面格式或大小不受支持。" }, { status: 400 });
    }
    url = `data:${image.type};base64,${Buffer.from(await image.arrayBuffer()).toString("base64")}`;
  }
  const table = () => supabaseAdmin.from("student_tasks");
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: old, error } = await table().select("id,updated_at,design_reason,design_image")
      .eq("user_id", userId).eq("task_id", "1-1").order("updated_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    const { info, history } = previousArtwork(old?.design_reason, old?.design_image);
    if (url && !history.some(e => e.url === url && e.prompt === design.prompt)) history.push({ url, prompt: design.prompt });
    const patch = { game_name: design.name, game_rules: design.rules, design_image: url || old?.design_image || "",
      design_reason: JSON.stringify({ ...info, game_type: design.gameType, ai_prompt: design.prompt, image_history: history }),
      duration_seconds: Math.min(7200, Math.max(0, Math.floor(Number(design.seconds) || 0))),
      updated_at: new Date(Math.max(Date.now(), (Date.parse(old?.updated_at || "") || 0) + 1)).toISOString() };
    if (!old) {
      const inserted = await table().insert({ ...patch, task_id: "1-1", user_id: userId });
      if (!inserted.error) return Response.json({ saved: true });
      if (inserted.error.code !== "23505") throw inserted.error;
    } else {
      const query = table().update(patch).eq("id", old.id).eq("user_id", userId);
      const updated = await (old.updated_at ? query.eq("updated_at", old.updated_at) : query.is("updated_at", null)).select("id").maybeSingle();
      if (updated.error) throw updated.error;
      if (updated.data) return Response.json({ saved: true });
    }
  }
  return Response.json({ error: "构思正在另一窗口保存，请重试。" }, { status: 409 });
}
