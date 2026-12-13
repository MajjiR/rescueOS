// The public site on Vercel is the homepage and the demo, nothing else: no login, and no way to
// the real operations or recordings. VOICELINK_DEMO=0 opens the whole app there; =1 closes it elsewhere.
import { NextResponse, type NextRequest } from 'next/server';

export function proxy(req: NextRequest) {
  const demoOnly = process.env.VOICELINK_DEMO ? process.env.VOICELINK_DEMO !== '0' : !!process.env.VERCEL;
  const { pathname } = req.nextUrl;
  if (!demoOnly || pathname === '/' || pathname === '/demo') return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Not part of the demo' }, { status: 404 });
  return NextResponse.redirect(new URL('/demo', req.url));
}

// everything but Next's own files and files with an extension (images, the icon)
export const config = { matcher: ['/((?!_next/|.*\\.[^/]+$).*)', '/api/:path*'] };
