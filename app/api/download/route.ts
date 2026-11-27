import { NextRequest, NextResponse } from "next/server";

/**
 * GET /api/download?url=<image url>
 *
 * Proxies the image through the server for download, so downloads
 * always work (some hosts block direct hotlinking/downloading).
 * If the file is very large (over 25 MB) or the upstream host doesn't
 * respond, it redirects to the original image URL — the browser opens
 * it in a new tab, and the download can happen from there.
 */

const MAX_PROXY_BYTES = 25 * 1024 * 1024;

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("url");
  if (!raw) {
    return NextResponse.json({ error: "No image URL provided." }, { status: 400 });
  }

  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return NextResponse.json({ error: "Invalid image URL." }, { status: 400 });
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") {
    return NextResponse.json(
      { error: "Only http/https image URLs are allowed." },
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
    // Couldn't reach upstream at all — redirect to the original.
    return NextResponse.redirect(target.toString(), 302);
  }

  if (!upstream.ok || !upstream.body) {
    return NextResponse.redirect(target.toString(), 302);
  }

  const length = Number(upstream.headers.get("content-length") || 0);
  if (length > MAX_PROXY_BYTES) {
    // File too large — open the original instead of proxying.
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
