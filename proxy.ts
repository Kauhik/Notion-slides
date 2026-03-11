import { NextRequest, NextResponse } from 'next/server';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 10;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const requestCounts = new Map<string, RateLimitEntry>();

function getClientIp(request: NextRequest): string {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const firstIp = forwardedFor.split(',')[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }

  return 'unknown';
}

export function proxy(request: NextRequest): NextResponse {
  const ip = getClientIp(request);
  const now = Date.now();
  const existingEntry = requestCounts.get(ip);

  if (!existingEntry || existingEntry.resetAt <= now) {
    requestCounts.set(ip, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS
    });
    return NextResponse.next();
  }

  if (existingEntry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return NextResponse.json(
      {
        error: 'Too many requests. Please wait a minute and try again.',
        code: 'RATE_LIMITED'
      },
      { status: 429 }
    );
  }

  requestCounts.set(ip, {
    count: existingEntry.count + 1,
    resetAt: existingEntry.resetAt
  });

  return NextResponse.next();
}

export const config = {
  matcher: ['/api/auth/validate', '/api/notion/pages', '/api/generate/from-page', '/api/generate']
};
