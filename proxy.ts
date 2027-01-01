import { NextRequest, NextResponse } from "next/server";
import { LOGIN_RETURN_HEADER } from "@/lib/auth/return-path";

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(
    crypto.getRandomValues(new Uint8Array(32)),
  ).toString("base64");
  const development = process.env.NODE_ENV === "development";
  const policy = [
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join("; ");

  // Next.jsがSSRするスクリプトにも同じnonceを付ける。受信値は信用しない。
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("x-syncnesto-pathname", request.nextUrl.pathname);
  requestHeaders.set(
    LOGIN_RETURN_HEADER,
    request.nextUrl.pathname + request.nextUrl.search,
  );
  requestHeaders.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  // nonceを含むHTMLを共有キャッシュから再配信しない。
  response.headers.set("Cache-Control", "private, no-store");
  if (
    request.nextUrl.pathname === "/shared" ||
    request.nextUrl.pathname.startsWith("/shared/") ||
    request.nextUrl.pathname.startsWith("/guest-invitations/") ||
    request.nextUrl.pathname.startsWith("/organization-invitations/")
  ) {
    response.headers.set("Referrer-Policy", "no-referrer");
  }
  return response;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
