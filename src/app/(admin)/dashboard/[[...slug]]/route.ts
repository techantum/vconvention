import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";

const pageRoot = path.join(process.cwd(), "src/stitch-pages");

export async function GET(request: Request, context: { params: Promise<{ slug?: string[] }> }) {
  try {
    await requireSession(request.headers);
  } catch {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const { slug } = await context.params;
  if (slug && slug.length > 1) {
    return new NextResponse("Not found", { status: 404 });
  }

  const key = slug?.[0] ?? "super-admin-dashboard";
  if (!/^[a-z0-9-]+$/.test(key)) {
    return new NextResponse("Not found", { status: 404 });
  }

  try {
    const html = await readFile(path.join(pageRoot, `${key}.html`), "utf8");
    return new NextResponse(html, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
