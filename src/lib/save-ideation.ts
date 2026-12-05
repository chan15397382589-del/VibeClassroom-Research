type Design = { name: string; rules: string[]; gameType: string; seconds: number; prompt: string };

export async function saveIdeation(token: string, design: Design, image: string) {
  const form = new FormData();
  form.set("design", JSON.stringify(design));
  if (image.startsWith("data:")) {
    const blob = await (await fetch(image)).blob();
    form.set("image", blob, "scene");
  } else form.set("image", image);
  const res = await fetch("/api/student/tasks", { method: "POST", headers: { Authorization: "Bearer " + token }, body: form });
  if (!res.ok) throw Error("画面未保存到课堂，请点击「保存并进入游戏设计」重试。");
}
