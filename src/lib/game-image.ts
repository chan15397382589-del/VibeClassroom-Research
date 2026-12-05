import "server-only";
import OpenAI from "openai";
import { getClassroomAI, imageModel } from "./classroom-ai";

export async function generateGameImage(prompt: string, size: OpenAI.ImageGenerateParams["size"] = "1024x1024", maxRetries?: number, reference?: File) {
  const images = getClassroomAI().images;
  const params = { model: imageModel, prompt, size, output_format: "png" as const, quality: "low" as const, n: 1 };
  const options = maxRetries === undefined ? {} : { maxRetries };
  const result = reference ? await images.edit({ ...params, image: reference }, options) : await images.generate(params, options);
  return result.data?.[0]?.b64_json;
}
