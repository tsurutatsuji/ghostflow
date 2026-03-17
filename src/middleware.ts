import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const AUTH_COOKIE = "ghostflow-auth";

export function middleware(request: NextRequest) {
  const password = process.env.GHOSTFLOW_PASSWORD;

  // パスワード未設定の場合は認証をスキップ
  if (!password) return NextResponse.next();

  const { pathname } = request.nextUrl;

  // ログインページ自体はスキップ
  if (pathname === "/login") return NextResponse.next();

  // API のログインエンドポイントもスキップ
  if (pathname === "/api/auth") return NextResponse.next();

  // 静的ファイルやNext.js内部パスはスキップ
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.endsWith(".ico")
  ) {
    return NextResponse.next();
  }

  // 認証チェック
  const authCookie = request.cookies.get(AUTH_COOKIE);
  if (authCookie?.value === "authenticated") {
    return NextResponse.next();
  }

  // 未認証 → ログインページにリダイレクト
  const loginUrl = new URL("/login", request.url);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
