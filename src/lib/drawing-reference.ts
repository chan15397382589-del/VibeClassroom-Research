import { MAX_REFERENCE_CHARS } from "./drawing-request";

export function pngDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// Resolve legacy image URLs in the browser. Keep edit uploads below the hosted request limit.
export async function drawingReference(src: string): Promise<string> {
  if (/^data:image\/(png|jpeg|webp);base64,/.test(src) && src.length <= MAX_REFERENCE_CHARS) return src;
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = src;
  try {
    await image.decode();
    const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", 0.86);
    if (!url.startsWith("data:image/jpeg;base64,") || url.length > MAX_REFERENCE_CHARS) throw Error();
    return url;
  } catch { throw Error("当前画面无法读取，请重新选择历史画面或根据规则生成新图。"); }
}
