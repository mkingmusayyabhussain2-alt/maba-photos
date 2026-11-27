import { NextRequest, NextResponse } from "next/server";

/**
 * GET /api/download?url=<image url>
 *
 * Image ko server se proxy kar ke download karwata hai, taake download
 * hamesha kaam kare (kuch hosts direct hotlink/download rok dete hain).
 * Agar file bohat bari ho (25 MB se zyada) ya upstream jawab na de,
 * to original image URL par redirect kar deta hai — browser use naye
 * tab mein khol dega, download wahan se ho jayega.
 */

const MAX_PROXY_BYTES = 25 * 1024 * 1024;

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("url");
  if (!raw) {
    return NextResponse.json({ error: "Koi image URL nahi di gayi." }, { status: 400 });
  }

  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return NextResponse.json({ error: "Galat image URL." }, { status: 400 });
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") {
    return NextResponse.json(
      { error: "Sirf http/https image URLs allowed hain." },
      { status: 400 },
    );
  }

  let upstream: Response;
  try {
    upstream = await fetch(target.toString(), {
      signal: AbortSignal.timeout(30000),
      headers: { "User-Agent": "MABA-Photos/1.0" },
    });
  } catch {
    // Upstream tak pahuncha hi nahi — original par bhej do.
    return NextResponse.redirect(target.toString(), 302);
  }

  if (!upstream.ok || !upstream.body) {
    return NextResponse.redirect(target.toString(), 302);
  }

  const length = Number(upstream.headers.get("content-length") || 0);
  if (length > MAX_PROXY_BYTES) {
    // Bohat bari file — proxy karne ke bajaye original khol do.
    return NextResponse.redirect(target.toString(), 302);
  }

  const contentType = upstream.headers.get("content-type") || "image/jpeg";
  const ext = contentType.includes("png")
    ? "png"
    : contentType.includes("webp")
      ? "webp"
      : contentType.includes("gif")
        ? "gif"
        : "jpg";
  const filename = `maba-photo-${Date.now()}.${ext}`;

  return new NextResponse(upstream.body, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "public, max-age=86400",
    },
  });
}
