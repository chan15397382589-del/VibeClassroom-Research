import "server-only";
import { MAX_REFERENCE_CHARS, drawingPrompt } from "./drawing-request";

export function parseDrawingInput(input: Record<string, unknown>, limit: number) {
  const prompt = drawingPrompt(input, limit);
  if (input.mode !== "edit") {
    if (input.reference !== undefined) throw Error("当前操作无需参考图。");
    return { prompt, reference: undefined };
  }
  const src = input.reference;
  if (typeof src !== "string" || src.length > MAX_REFERENCE_CHARS) throw Error("请选择有效的参考图。");
  const match = /^data:image\/(png|jpeg|webp);base64,/.exec(src);
  if (!match) throw Error("参考图格式无效。");
  const bytes = Buffer.from(src.slice(match[0].length), "base64");
  const format = match[1];
  const valid = format === "png" ? bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" :
    format === "jpeg" ? bytes.subarray(0, 3).toString("hex") === "ffd8ff" :
    bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!valid) throw Error("参考图内容无效。");
  return { prompt, reference: new File([new Uint8Array(bytes)], "scene." + format, { type: "image/" + format }) };
}
