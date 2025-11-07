import type { NextApiRequest } from 'next';
import { Server as IOServer } from 'socket.io';
import type { Server as HTTPServer } from 'http';
import { listMessages, getMessage } from '../../lib/mailtm';

export const config = {
  api: { bodyParser: false },
};

type SocketServerWithIO = HTTPServer & { io?: IOServer };

export default function handler(req: NextApiRequest & { socket: any }, res: any) {
  if (!res.socket.server.io) {
    const httpServer: SocketServerWithIO = res.socket.server as SocketServerWithIO;
    const io = new IOServer(httpServer, { path: '/api/socket', addTrailingSlash: false, cors: { origin: '*'} });
    httpServer.io = io;

    io.on('connection', (socket) => {
      let token: string | null = null;
      let accountId: string | null = null;
      let ttlMs = 60 * 60 * 1000;
      let timer: ReturnType<typeof setInterval> | null = null;
      let lastIds = new Set<string>();

      const start = () => {
        if (timer) clearInterval(timer);
        timer = setInterval(async () => {
          if (!token) return;
          try {
            const raw = await listMessages(token);
            const now = Date.now();
            const msgs = await Promise.all(
              raw.map(async (m: any) => {
                const full = await getMessage(token!, m.id);
                const createdAt = new Date(full.createdAt).toISOString();
                if (now - new Date(createdAt).getTime() > ttlMs) return null;
                const attachments = (full.attachments || []).map((a: any) => ({
                  id: a.id,
                  filename: a.filename,
                  size: a.size,
                  downloadUrl: `/api/attachments/download?mid=${encodeURIComponent(full.id)}&aid=${encodeURIComponent(a.id)}&name=${encodeURIComponent(a.filename)}`,
                }));
                return {
                  id: full.id,
                  from: full.from,
                  subject: full.subject,
                  intro: full.intro,
                  createdAt,
                  hasAttachments: full.hasAttachments,
                  html: full.html?.[0] || null,
                  text: full.text || null,
                  attachments,
                };
              })
            );
            const filtered = msgs.filter(Boolean) as any[];
            const newIds = new Set(filtered.map((m: any) => m.id));
            // Only emit when changed
            const changed = filtered.length !== lastIds.size || filtered.some((m: any) => !lastIds.has(m.id));
            if (changed) {
              socket.emit('inbox', filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
              lastIds = newIds;
            }
          } catch (e) {
            // ignore
          }
        }, 5000);
      };

      socket.on('subscribe', (data: { token: string; accountId: string; ttl: number }) => {
        token = data.token;
        accountId = data.accountId;
        ttlMs = data.ttl || ttlMs;
        lastIds = new Set();
        socket.emit('clear');
        start();
      });

      socket.on('setTtl', (data: { ttl: number }) => {
        ttlMs = data.ttl;
      });

      socket.on('rotate', () => {
        lastIds = new Set();
        socket.emit('clear');
      });

      socket.on('disconnect', () => {
        if (timer) clearInterval(timer);
      });
    });
  }
  res.end();
}
