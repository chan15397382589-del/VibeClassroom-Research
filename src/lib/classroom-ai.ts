import OpenAI from "openai";

export const gameModel = process.env.OPENAI_GAME_MODEL || "gpt-5.4-mini";
export const imageModel = process.env.OPENAI_IMAGE_MODEL || "gpt-image-2.5-flare";

let client: OpenAI | undefined;

export function getClassroomAI(): OpenAI {
  if (!client) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("课堂 AI 服务缺少 OPENAI_API_KEY");
    client = new OpenAI({ apiKey, baseURL: "https://api.openai.com/v1" });
  }
  return client;
}
