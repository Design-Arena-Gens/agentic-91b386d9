import { NextRequest } from 'next/server';
import crypto from 'crypto';

const SECRET = process.env.ATTACHMENT_SECRET || 'dev-secret-change-me';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const url = searchParams.get('url');
  const name = searchParams.get('name') || 'attachment';
  const exp = parseInt(searchParams.get('exp') || '0', 10);
  const sig = searchParams.get('sig');
  const mid = searchParams.get('mid');
  const aid = searchParams.get('aid');

  let finalUrl = url || '';
  if (!finalUrl && mid && aid) {
    // Back-compat path from socket messages
    finalUrl = `https://api.mail.tm/messages/${encodeURIComponent(mid)}/attachments/${encodeURIComponent(aid)}`;
  }

  if (!finalUrl || !sig || !exp) return new Response('Bad Request', { status: 400 });
  if (Math.floor(Date.now() / 1000) > exp) return new Response('Expired', { status: 403 });
  const expected = crypto.createHmac('sha256', SECRET).update(`${finalUrl}|${exp}`).digest('hex');
  if (expected !== sig) return new Response('Invalid signature', { status: 403 });

  // Proxy download; requires Authorization header from client token is not available here.
  // For mail.tm attachments, content is public with token; we cannot attach user's token.
  // So we fetch without auth; if it fails, return 403.
  const res = await fetch(finalUrl);
  if (!res.ok) return new Response('Cannot fetch', { status: 403 });
  const headers = new Headers(res.headers);
  headers.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
  return new Response(res.body, { status: 200, headers });
}
