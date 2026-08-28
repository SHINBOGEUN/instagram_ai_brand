import { NextRequest, NextResponse } from "next/server";

/**
 * Server-side proxy for publication (admin) APIs.
 * Browser never receives ADMIN_BASIC_PASSWORD — only this route attaches it.
 */
const API_BASE =
  process.env.API_INTERNAL_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:3001/api/v1";

function adminAuthHeader(): string | null {
  const user = process.env.ADMIN_BASIC_USER ?? "admin";
  const pass = process.env.ADMIN_BASIC_PASSWORD ?? "";
  if (!pass) {
    // Dev: backend may allow empty password in development
    return null;
  }
  const token = Buffer.from(`${user}:${pass}`).toString("base64");
  return `Basic ${token}`;
}

async function proxy(req: NextRequest, pathParts: string[]) {
  const path = pathParts.map(encodeURIComponent).join("/");
  const url = new URL(req.url);
  const target = `${API_BASE.replace(/\/$/, "")}/${path}${url.search}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const auth = adminAuthHeader();
  if (auth) {
    headers.Authorization = auth;
    headers["x-admin-key"] = process.env.ADMIN_BASIC_PASSWORD ?? "";
  }

  const init: RequestInit = {
    method: req.method,
    headers,
    cache: "no-store",
  };
  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = await req.text();
  }

  const res = await fetch(target, init);
  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: {
      "Content-Type": res.headers.get("Content-Type") ?? "application/json",
    },
  });
}

type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  return proxy(req, path);
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  return proxy(req, path);
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  return proxy(req, path);
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  return proxy(req, path);
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  return proxy(req, path);
}
