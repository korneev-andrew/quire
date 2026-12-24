import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import {
  createGateway,
  generateImage,
  generateText,
  Output,
  type ImageModel,
  type LanguageModel,
} from "ai";

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function languageModel(): LanguageModel | null {
  const openaiKey = env("OPENAI_API_KEY");
  if (openaiKey) return createOpenAI({ apiKey: openaiKey })("gpt-6-luna");

  const anthropicKey = env("ANTHROPIC_API_KEY");
  if (anthropicKey) return createAnthropic({ apiKey: anthropicKey })("claude-haiku-5-5");

  const googleKey = env("GOOGLE_GENERATIVE_AI_API_KEY");
  if (googleKey) return createGoogle({ apiKey: googleKey })("gemini-3.5-flash-lite");

  const gatewayKey = env("AI_GATEWAY_API_KEY");
  if (gatewayKey) return createGateway({ apiKey: gatewayKey })("openai/gpt-6-luna");

  return null;
}

function imageModel(): ImageModel | null {
  const openaiKey = env("OPENAI_API_KEY");
  if (openaiKey) return createOpenAI({ apiKey: openaiKey }).image("gpt-image-2.6-flare");

  const gatewayKey = env("AI_GATEWAY_API_KEY");
  if (gatewayKey) return createGateway({ apiKey: gatewayKey }).image("openai/gpt-image-2.6-flare");

  return null;
}

export function llmConfigured(): boolean {
  return languageModel() !== null;
}

export function imageConfigured(): boolean {
  return imageModel() !== null;
}

export function isSafetyRejection(error: unknown): boolean {
  const parts: string[] = [];
  if (error instanceof Error) {
    parts.push(error.message);
    if (error.cause instanceof Error) parts.push(error.cause.message);
  } else if (typeof error === "string") {
    parts.push(error);
  }
  const message = parts.join(" ");
  return /rejected by the safety system/i.test(message) || /safety_violations=/i.test(message);
}

export async function completeJson(system: string, user: string, maxTokens: number): Promise<unknown> {
  const model = languageModel();
  if (!model) throw new Error("llm unavailable");
  const { output } = await generateText({
    model,
    instructions: system,
    prompt: user,
    maxOutputTokens: maxTokens,
    output: Output.json(),
    providerOptions: {
      openai: { reasoningEffort: "low" },
      anthropic: { thinking: { type: "disabled" } },
      google: { thinkingConfig: { thinkingLevel: "low" } },
    },
  });
  return output;
}

export async function generateScenePng(prompt: string): Promise<string> {
  const model = imageModel();
  if (!model) throw new Error("image unavailable");
  const { image } = await generateImage({
    model,
    prompt,
    size: "1536x1024",
    providerOptions: {
      openai: {
        quality: "medium",
        complexity: "high",
        outputFormat: "png",
        background: "opaque",
      },
    },
  });
  const mediaType = image.mediaType.startsWith("image/") ? image.mediaType : "image/png";
  return `data:${mediaType};base64,${image.base64}`;
}
