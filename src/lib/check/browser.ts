// The browser's side of the scam check: makes a screenshot small enough to send, and reads the streamed steps.
import type { CheckEvent } from "@/core/check/report";
import { browserLanguage } from "@/messages/client/context";

export type CheckInput = { text: string } | { image: { mimeType: string; data: string } };

const LONGEST_SIDE = 2000;
/** Base64 letters, a little under what the server takes. */
const SEND_MAX = 3_800_000;

/** A phone screenshot as a JPEG. Drawing it again also drops its hidden details, such as the place and time. */
export async function toPicture(file: File): Promise<{ mimeType: string; data: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const draw = canvas.getContext("2d");
  if (!draw) throw new Error("no canvas");
  draw.fillStyle = "#fff"; // a see-through picture would turn black
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.85, 0.6]) {
    const data = canvas.toDataURL("image/jpeg", quality).split(",")[1];
    if (data.length <= SEND_MAX) return { mimeType: "image/jpeg", data };
  }
  throw new Error("picture too large");
}

/** This internet connection has used up its checks for the hour. */
export class TooMany extends Error {}

/** Sends the post and hands over each event as it arrives. Throws when the server can't be reached or stops early. */
export async function streamCheck(input: CheckInput, onEvent: (event: CheckEvent) => void, signal: AbortSignal): Promise<void> {
  const response = await fetch("/api/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...input, lang: browserLanguage().lang }), signal });
  if (response.status === 429) throw new TooMany();
  if (!response.ok || !response.body) throw new Error(String(response.status));
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  let last: CheckEvent["type"] | null = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = (rest + value).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      const event = JSON.parse(line) as CheckEvent;
      last = event.type;
      onEvent(event);
    }
  }
  if (last !== "explanation" && last !== "unreadable" && last !== "failed") throw new Error("ended early");
}
