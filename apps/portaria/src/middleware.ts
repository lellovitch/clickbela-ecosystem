import { NextResponse, type NextRequest } from "next/server";

const DEVICE_COOKIE = "portaria_dispositivo";

// Garante que cada navegador tenha um identificador de dispositivo (usado para aprovar aparelhos
// da portaria e para a auditoria).
export function middleware(req: NextRequest) {
  if (req.cookies.get(DEVICE_COOKIE)) return NextResponse.next();
  const id = crypto.randomUUID();
  const headers = new Headers(req.headers);
  const existing = headers.get("cookie");
  headers.set("cookie", `${existing ? existing + "; " : ""}${DEVICE_COOKIE}=${id}`);
  const res = NextResponse.next({ request: { headers } });
  res.cookies.set(DEVICE_COOKIE, id, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production" && process.env.PORTARIA_HTTP !== "1",
    path: "/",
    maxAge: 60 * 60 * 24 * 365 * 3,
  });
  return res;
}

export const config = {
  matcher: ["/((?!_next/|models/|favicon.ico|manifest.webmanifest|icon).*)"],
};
