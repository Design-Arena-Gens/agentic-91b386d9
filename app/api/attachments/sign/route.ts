import { NextRequest } from 'next/server';
import crypto from 'crypto';

const SECRET = process.env.ATTACHMENT_SECRET || 'dev-secret-change-me';

export async function POST(req: NextRequest) {
  const { url, filename } = await req.json();
  const exp = Math.floor(Date.now() / 1000) + 60; // 60s
  const payload = `${url}|${exp}`;
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('hex');
  const signedUrl = `/api/attachments/download?url=${encodeURIComponent(url)}&name=${encodeURIComponent(filename)}&exp=${exp}&sig=${sig}`;
  return new Response(JSON.stringify({ signedUrl }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}
