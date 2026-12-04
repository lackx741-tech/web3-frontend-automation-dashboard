import { NextResponse, type NextRequest } from "next/server";

// Mirror pages rewrite their visible URL to the cloned site's real path plus
// ?nxclone=<id> so an SPA's router resolves the correct route. That spoofed
// URL is a real navigable address — on reload or direct entry it must serve
// the clone's mirror again, not the desk. Any request carrying nxclone is
// rewritten to the mirror endpoint; everything else passes untouched.
export function middleware(request: NextRequest) {
  const cloneId = request.nextUrl.searchParams.get("nxclone");
  if (!cloneId || !/^\d+$/.test(cloneId)) {
    return NextResponse.next();
  }
  const target = request.nextUrl.clone();
  target.pathname = `/api/clones/${cloneId}/mirror`;
  target.searchParams.delete("nxclone");
  return NextResponse.rewrite(target);
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|nexus-mirror-sw.js|favicon.ico).*)"],
};
