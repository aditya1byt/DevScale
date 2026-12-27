import { apiError } from "./api-response";

export const maxBodyBytes = 64 * 1024;

// Count received bytes too. Streaming requests may have no Content-Length.
export async function readBody(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let json = "",
    size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBodyBytes) {
        void reader.cancel().catch(() => {});
        return apiError("Request too large", 413);
      }
      json += decoder.decode(value, { stream: true });
    }
    const parsed = JSON.parse(json + decoder.decode());
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}
