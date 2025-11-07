"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import clsx from 'classnames';
import io, { Socket } from 'socket.io-client';

type Message = {
  id: string;
  from: { address: string; name?: string };
  subject: string;
  intro?: string;
  createdAt: string; // ISO
  hasAttachments?: boolean;
  html?: string | null;
  text?: string | null;
  attachments?: { id: string; filename: string; size: number; downloadUrl?: string }[];
};

type Account = { address: string; token: string; accountId: string };

const TTL_OPTIONS = [
  { label: '10m', ms: 10 * 60 * 1000 },
  { label: '1h', ms: 60 * 60 * 1000 },
  { label: '6h', ms: 6 * 60 * 60 * 1000 },
  { label: '24h', ms: 24 * 60 * 60 * 1000 },
];

function formatTimeAgo(dateIso: string) {
  const diff = Date.now() - new Date(dateIso).getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const d = Math.floor(hr / 24);
  return `${d}d ago`;
}

function sanitizeHtml(html: string) {
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true }, FORBID_TAGS: ['script', 'style'] });
}

function summarize(text: string, maxPoints = 3): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  const sentences = clean.split(/(?<=[.!?])\s+/).slice(0, 8);
  const picked: string[] = [];
  for (const s of sentences) if (picked.length < maxPoints && s.length > 0) picked.push(s);
  return picked.length ? picked : [clean.slice(0, 140) + (clean.length > 140 ? '?' : '')];
}

function phishingRisk(text: string): 'Low' | 'Medium' | 'High' {
  const t = text.toLowerCase();
  let score = 0;
  const signals = [
    /urgent|immediately|suspend|verify account|password/i,
    /click\s+here|login now|confirm now/i,
    /bank|crypto|wire|gift card|invoice/i,
    /attachment|macro|enable content/i,
    /unknown sender|unrecognized/i,
  ];
  signals.forEach((r) => {
    if (r.test(t)) score += 1;
  });
  if (/http:\/\//i.test(t)) score += 1; // insecure links
  return score >= 4 ? 'High' : score >= 2 ? 'Medium' : 'Low';
}

function suggestUsernames(seed: string, n = 6): string[] {
  const adjectives = ['swift', 'silent', 'bright', 'stealth', 'luminous', 'nimble', 'nova', 'pixel', 'zen', 'quantum'];
  const nouns = ['sparrow', 'wolf', 'falcon', 'comet', 'river', 'ember', 'shadow', 'glider', 'aurora', 'byte'];
  const base = seed.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'guest';
  const out = new Set<string>();
  let i = 0;
  while (out.size < n && i < 100) {
    const a = adjectives[(Math.random() * adjectives.length) | 0];
    const b = nouns[(Math.random() * nouns.length) | 0];
    const num = (Math.random() * 999) | 0;
    out.add(`${a}${b}${num}`);
    i++;
  }
  return Array.from(out);
}

export default function HomePage() {
  const [account, setAccount] = useState<Account | null>(null);
  const [inbox, setInbox] = useState<Message[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [ttl, setTtl] = useState<number>(60 * 60 * 1000);
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('itm_account');
    const savedTtl = localStorage.getItem('itm_ttl');
    if (saved) setAccount(JSON.parse(saved));
    if (savedTtl) setTtl(parseInt(savedTtl));
  }, []);

  useEffect(() => {
    if (!account) return;
    setConnecting(true);
    const socket = io(undefined, { path: '/api/socket' });
    socketRef.current = socket;
    socket.on('connect', () => {
      socket.emit('subscribe', { token: account.token, accountId: account.accountId, ttl });
      setConnecting(false);
    });
    socket.on('inbox', (messages: Message[]) => {
      setInbox(messages);
      if (messages.length && !selectedId) setSelectedId(messages[0].id);
    });
    socket.on('clear', () => {
      setInbox([]);
      setSelectedId(null);
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account]);

  useEffect(() => {
    if (socketRef.current) {
      socketRef.current.emit('setTtl', { ttl });
    }
    localStorage.setItem('itm_ttl', String(ttl));
  }, [ttl]);

  const selected = useMemo(() => inbox.find((m) => m.id === selectedId) || null, [inbox, selectedId]);

  async function createOrRotate() {
    setLoading(true);
    try {
      const res = await fetch('/api/email/create', { method: 'POST' });
      const data = await res.json();
      setAccount(data);
      localStorage.setItem('itm_account', JSON.stringify(data));
      if (socketRef.current) socketRef.current.emit('rotate');
    } finally {
      setLoading(false);
    }
  }

  function clearInbox() {
    setInbox([]);
    setSelectedId(null);
  }

  async function presignAttachment(url: string, name: string) {
    const res = await fetch('/api/attachments/sign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, filename: name }) });
    const { signedUrl } = await res.json();
    window.open(signedUrl, '_blank');
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="md:col-span-2 flex flex-col gap-3">
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3 bg-white dark:bg-neutral-950">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="text-sm opacity-70">Address</span>
              <div className="font-mono text-sm px-2 py-1 rounded bg-neutral-100 dark:bg-neutral-800">
                {account ? account.address : '? not generated ?'}
              </div>
              <button className="text-xs px-2 py-1 rounded bg-neutral-200 dark:bg-neutral-800" onClick={() => account && navigator.clipboard.writeText(account.address)}>Copy</button>
            </div>
            <div className="flex items-center gap-2">
              <select
                className="text-sm px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent"
                value={ttl}
                onChange={(e) => setTtl(parseInt(e.target.value))}
              >
                {TTL_OPTIONS.map((o) => (
                  <option key={o.ms} value={o.ms}>{o.label}</option>
                ))}
              </select>
              <button
                onClick={createOrRotate}
                className={clsx('px-3 py-1.5 rounded text-sm font-medium', loading ? 'opacity-50' : 'bg-brand-600 text-white hover:bg-brand-700')}
                disabled={loading}
              >{account ? 'Rotate' : 'Generate'}</button>
              <button onClick={clearInbox} className="px-3 py-1.5 rounded text-sm border border-neutral-300 dark:border-neutral-700">Clear</button>
            </div>
          </div>
          {connecting && <div className="text-xs mt-2 text-brand-600">Connecting real-time?</div>}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
            <div className="px-3 py-2 border-b border-neutral-200 dark:border-neutral-800 text-sm flex items-center justify-between">
              <span className="font-medium">Inbox</span>
              <span className="opacity-60">{inbox.length} msgs</span>
            </div>
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {inbox.map((m) => (
                <button key={m.id} onClick={() => setSelectedId(m.id)} className={clsx('w-full text-left px-3 py-2 hover:bg-neutral-50 dark:hover:bg-neutral-900', selectedId === m.id && 'bg-neutral-50 dark:bg-neutral-900')}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-sm">{m.subject || '(no subject)'}</div>
                      <div className="truncate text-xs opacity-70">{m.from?.address}</div>
                    </div>
                    <div className="text-xs opacity-60 whitespace-nowrap">{formatTimeAgo(m.createdAt)}</div>
                  </div>
                  {m.intro && <div className="truncate text-xs opacity-70">{m.intro}</div>}
                </button>
              ))}
              {inbox.length === 0 && (
                <div className="px-3 py-6 text-sm opacity-70">No messages yet. Share your address and wait here.</div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
            <div className="px-3 py-2 border-b border-neutral-200 dark:border-neutral-800 text-sm flex items-center justify-between">
              <span className="font-medium">Message</span>
              {selected && <span className="opacity-60 text-xs">{selected.from?.address}</span>}
            </div>
            <div className="p-3 space-y-3">
              {!selected && <div className="text-sm opacity-70">Select a message</div>}
              {selected && (
                <div className="space-y-3">
                  <div>
                    <div className="font-semibold">{selected.subject || '(no subject)'}</div>
                    <div className="text-xs opacity-70">{new Date(selected.createdAt).toLocaleString()}</div>
                  </div>
                  {selected.html ? (
                    <div className="prose prose-sm max-w-none dark:prose-invert" dangerouslySetInnerHTML={{ __html: sanitizeHtml(selected.html) }} />
                  ) : (
                    <pre className="text-sm whitespace-pre-wrap">{selected.text || '(no content)'}</pre>
                  )}
                  {selected.attachments && selected.attachments.length > 0 && (
                    <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
                      <div className="text-sm font-medium mb-1">Attachments</div>
                      <div className="flex flex-col gap-2">
                        {selected.attachments.map((a) => (
                          <button key={a.id} className="text-sm text-brand-600 text-left underline" onClick={() => presignAttachment(a.downloadUrl || '', a.filename)}>
                            {a.filename} <span className="opacity-60">({Math.round(a.size / 1024)} KB)</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <aside className="md:col-span-1 rounded-xl border border-neutral-200 dark:border-neutral-800 p-3 bg-white dark:bg-neutral-950">
        <div className="text-sm font-medium mb-2">AI Helper</div>
        {selected ? (
          <div className="space-y-3">
            <div>
              <div className="text-xs opacity-70 mb-1">Summary</div>
              {summarize((selected.text || selected.html || '').replace(/<[^>]+>/g, ' ')).map((s, i) => (
                <div key={i} className="text-sm">? {s}</div>
              ))}
            </div>
            <div>
              <div className="text-xs opacity-70 mb-1">Phishing Risk</div>
              <span className={clsx('text-sm font-semibold', {
                'text-emerald-600': phishingRisk(selected.text || selected.html || '') === 'Low',
                'text-amber-600': phishingRisk(selected.text || selected.html || '') === 'Medium',
                'text-red-600': phishingRisk(selected.text || selected.html || '') === 'High',
              })}>{phishingRisk(selected.text || selected.html || '')}</span>
            </div>
            <div>
              <div className="text-xs opacity-70 mb-1">Username Suggestions</div>
              <div className="flex flex-wrap gap-2">
                {suggestUsernames(account?.address || '').map((u) => (
                  <span key={u} className="px-2 py-1 rounded bg-neutral-100 dark:bg-neutral-800 text-xs font-mono">{u}</span>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="text-sm opacity-70">Generate an address and open a message to see AI insights.</div>
        )}
      </aside>
    </div>
  );
}
