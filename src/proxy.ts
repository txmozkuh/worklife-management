import { NextResponse, type NextRequest } from "next/server"
import { AUTH_COOKIE, isAuthed } from "@/lib/auth"

export async function proxy(request: NextRequest) {
  if (await isAuthed(request.cookies.get(AUTH_COOKIE)?.value)) return NextResponse.next()
  return NextResponse.redirect(new URL("/login", request.url))
}

export const config = {
  matcher: ["/((?!login|api/cron|_next/static|_next/image|favicon.ico).*)"],
}
