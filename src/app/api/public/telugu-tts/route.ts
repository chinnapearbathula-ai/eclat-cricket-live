import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function splitIntoTtsChunks(text: string, maxLen = 180): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const chunks: string[] = [];
  let remaining = cleaned;
  while (remaining.length > maxLen) {
    let splitIdx = -1;
    for (let i = maxLen; i >= Math.floor(maxLen * 0.5); i--) {
      if (".,!?;:|—–- ".includes(remaining[i])) {
        splitIdx = i + 1;
        break;
      }
    }
    if (splitIdx <= 0) splitIdx = maxLen;
    chunks.push(remaining.slice(0, splitIdx).trim());
    remaining = remaining.slice(splitIdx).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawText = (searchParams.get("text") ?? "").trim();

  if (!rawText) {
    return NextResponse.json({ error: "text query is required" }, { status: 400 });
  }

  const clipped = rawText.slice(0, 600);
  const chunks = splitIntoTtsChunks(clipped, 180);

  try {
    const buffers: Buffer[] = [];
    for (const chunk of chunks) {
      const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
        chunk
      )}&tl=te&client=tw-ob`;
      const res = await fetch(ttsUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          Referer: "https://translate.google.com/",
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        return NextResponse.json(
          { error: `TTS upstream returned ${res.status}` },
          { status: 502 }
        );
      }
      const arr = await res.arrayBuffer();
      buffers.push(Buffer.from(arr));
    }

    const merged = Buffer.concat(buffers);
    return new NextResponse(merged, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(merged.length),
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "TTS synthesis failed" },
      { status: 502 }
    );
  }
}
