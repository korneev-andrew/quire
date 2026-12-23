import type { DirectOk, DirectRequest, DirectResponse } from "./types";

export async function llmAvailable(): Promise<boolean> {
  try {
    const response = await fetch("/api/direct", { method: "GET" });
    if (!response.ok) return false;
    const data = (await response.json()) as { available?: boolean };
    return Boolean(data.available);
  } catch {
    return false;
  }
}

export async function direct(body: DirectRequest): Promise<DirectOk | null> {
  try {
    const response = await fetch("/api/direct", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json()) as DirectResponse;
    if (!response.ok || !data.ok) return null;
    return data;
  } catch {
    return null;
  }
}
