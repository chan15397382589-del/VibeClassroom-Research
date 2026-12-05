import "server-only";
import OpenAI from "openai";
import { getClassroomAI, imageModel } from "./classroom-ai";

export async function generateGameImage(prompt: string, size: OpenAI.ImageGenerateParams["size"] = "1024x1024", maxRetries?: number) {
  const result = await getClassroomAI().images.generate({
    model: imageModel, prompt, size, output_format: "png", quality: "low", n: 1,
  }, maxRetries === undefined ? {} : { maxRetries });
  return result.data?.[0]?.b64_json;
}
