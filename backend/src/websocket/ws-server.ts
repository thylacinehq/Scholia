import { Server as HttpServer } from 'http';
import WebSocket, { WebSocketServer } from 'ws';
import { verifyAccessToken } from '../utils/jwt';
import { query } from '../database/db';

interface ExtendedWebSocket extends WebSocket {
  userId?: string;
  tenantId?: string;
  displayName?: string;
  isAlive?: boolean;
}

const clients = new Map<string, Set<ExtendedWebSocket>>();

// Board rooms: key = `${tenantId}:board:${boardId}`, value = Set of userIds
const boardRooms = new Map<string, Set<string>>();

// In-memory huddle state: key = `${tenantId}:${channelId}`, value = Set of { userId, displayName }
interface HuddleParticipant { userId: string; displayName: string; }
const huddles = new Map<string, Map<string, HuddleParticipant>>();

export function setupWebSocket(server: HttpServer) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  // Heartbeat to detect dead connections
  const heartbeat = setInterval(() => {
    wss.clients.forEach((ws) => {
      const ext = ws as ExtendedWebSocket;
      if (!ext.isAlive) return ws.terminate();
      ext.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on('close', () => clearInterval(heartbeat));

  wss.on('connection', (ws: ExtendedWebSocket, req) => {
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    // Authenticate from query param or first message
    const url = new URL(req.url || '', `http://localhost`);
    const token = url.searchParams.get('token');

    if (token) {
      try {
        const payload = verifyAccessToken(token) as { id: string; tenantId: string; display_name?: string };
        ws.userId = payload.id;
        ws.tenantId = payload.tenantId;
        registerClient(ws);
        // Fetch display name for huddle use
        query('SELECT display_name FROM users WHERE id = $1', [ws.userId])
          .then(r => { ws.displayName = r.rows[0]?.display_name || ws.userId; })
          .catch(() => {});
        ws.send(JSON.stringify({ type: 'connected', payload: { userId: ws.userId } }));
        updatePresence(ws.userId, ws.tenantId, 'online');
      } catch {
        ws.close(4001, 'Invalid token');
        return;
      }
    }

    ws.on('message', (data) => {
      try {
        const event = JSON.parse(data.toString()) as { type: string; payload: Record<string, unknown> };

        // Auth via message if not via query param
        if (event.type === 'auth' && !ws.userId) {
          const tok = event.payload.token as string;
          try {
            const payload = verifyAccessToken(tok) as { id: string; tenantId: string };
            ws.userId = payload.id;
            ws.tenantId = payload.tenantId;
            registerClient(ws);
            ws.send(JSON.stringify({ type: 'authenticated', payload: { userId: ws.userId } }));
            updatePresence(ws.userId, ws.tenantId, 'online');
          } catch {
            ws.close(4001, 'Invalid token');
          }
          return;
        }

        if (!ws.userId) return;

        handleClientEvent(ws, event);
      } catch {
        // ignore malformed messages
      }
    });

    ws.on('close', () => {
      if (ws.userId) {
        // Leave any huddles
        leaveAllHuddles(ws);
        unregisterClient(ws);
        updatePresence(ws.userId, ws.tenantId!, 'offline');
      }
    });

    ws.on('error', (err) => console.error('WebSocket error:', err));
  });

  console.log('WebSocket server ready at /ws');
}

function registerClient(ws: ExtendedWebSocket) {
  const key = `${ws.tenantId}:${ws.userId}`;
  if (!clients.has(key)) clients.set(key, new Set());
  clients.get(key)!.add(ws);
}

function unregisterClient(ws: ExtendedWebSocket) {
  const key = `${ws.tenantId}:${ws.userId}`;
  clients.get(key)?.delete(ws);
  if (clients.get(key)?.size === 0) clients.delete(key);

  // Remove from all board rooms
  if (ws.tenantId && ws.userId) {
    boardRooms.forEach((userIds, roomKey) => {
      if (roomKey.startsWith(`${ws.tenantId}:board:`)) {
        userIds.delete(ws.userId!);
        if (userIds.size === 0) boardRooms.delete(roomKey);
      }
    });
  }
}

function handleClientEvent(ws: ExtendedWebSocket, event: { type: string; payload: Record<string, unknown> }) {
  switch (event.type) {
    case 'typing':
      broadcastToChannel(ws.tenantId!, event.payload.channel_id as string, {
        type: 'typing.start',
        payload: { channel_id: event.payload.channel_id, user_id: ws.userId, display_name: ws.displayName },
      }, ws.userId);
      break;

    case 'presence':
      updatePresence(ws.userId!, ws.tenantId!, event.payload.status as string);
      break;

    case 'message.read':
      query(`
        UPDATE channel_members SET last_read_at = NOW()
        WHERE channel_id = $1 AND user_id = $2
      `, [event.payload.channel_id, ws.userId]).catch(console.error);
      break;

    // ── Board room subscriptions ─────────────────────────────────────
    case 'board.subscribe': {
      const boardId = event.payload.board_id as string;
      if (boardId && ws.tenantId && ws.userId) {
        const roomKey = `${ws.tenantId}:board:${boardId}`;
        if (!boardRooms.has(roomKey)) boardRooms.set(roomKey, new Set());
        boardRooms.get(roomKey)!.add(ws.userId);
      }
      break;
    }

    case 'board.unsubscribe': {
      const boardId = event.payload.board_id as string;
      if (boardId && ws.tenantId && ws.userId) {
        const roomKey = `${ws.tenantId}:board:${boardId}`;
        boardRooms.get(roomKey)?.delete(ws.userId);
        if (boardRooms.get(roomKey)?.size === 0) boardRooms.delete(roomKey);
      }
      break;
    }

    // ── Huddle signaling ──────────────────────────────────────────────
    case 'huddle.join': {
      const channelId = event.payload.channel_id as string;
      const key = `${ws.tenantId}:${channelId}`;
      if (!huddles.has(key)) huddles.set(key, new Map());
      const room = huddles.get(key)!;
      const existing = Array.from(room.values());

      room.set(ws.userId!, { userId: ws.userId!, displayName: ws.displayName || ws.userId! });

      // Send current participants to joiner
      ws.send(JSON.stringify({
        type: 'huddle.state',
        payload: { channel_id: channelId, participants: existing },
      }));
      // Notify others
      room.forEach((p, uid) => {
        if (uid !== ws.userId) {
          broadcastToUser(ws.tenantId!, uid, {
            type: 'huddle.participant_joined',
            payload: { channel_id: channelId, user_id: ws.userId, display_name: ws.displayName },
          });
        }
      });
      // Broadcast updated room size to channel members
      broadcastToChannel(ws.tenantId!, channelId, {
        type: 'huddle.count',
        payload: { channel_id: channelId, count: room.size },
      });
      break;
    }

    case 'huddle.leave': {
      const channelId = event.payload.channel_id as string;
      handleHuddleLeave(ws, channelId);
      break;
    }

    // WebRTC offer/answer/ice — relay peer-to-peer
    case 'huddle.offer':
    case 'huddle.answer':
    case 'huddle.ice': {
      const toUserId = event.payload.to as string;
      if (toUserId && ws.tenantId) {
        broadcastToUser(ws.tenantId, toUserId, {
          type: event.type,
          payload: { ...event.payload, from: ws.userId },
        });
      }
      break;
    }
  }
}

function handleHuddleLeave(ws: ExtendedWebSocket, channelId: string) {
  const key = `${ws.tenantId}:${channelId}`;
  const room = huddles.get(key);
  if (!room) return;
  room.delete(ws.userId!);
  if (room.size === 0) huddles.delete(key);

  // Notify remaining participants
  if (ws.tenantId) {
    room.forEach((_, uid) => {
      broadcastToUser(ws.tenantId!, uid, {
        type: 'huddle.participant_left',
        payload: { channel_id: channelId, user_id: ws.userId },
      });
    });
    broadcastToChannel(ws.tenantId, channelId, {
      type: 'huddle.count',
      payload: { channel_id: channelId, count: room.size },
    });
  }
}

function leaveAllHuddles(ws: ExtendedWebSocket) {
  huddles.forEach((room, key) => {
    if (room.has(ws.userId!)) {
      const channelId = key.split(':').slice(1).join(':');
      handleHuddleLeave(ws, channelId);
    }
  });
}

export function getHuddleParticipants(tenantId: string, channelId: string): HuddleParticipant[] {
  return Array.from(huddles.get(`${tenantId}:${channelId}`)?.values() || []);
}

export function getConnectionCount(): number {
  let count = 0;
  clients.forEach((sockets) => { count += sockets.size; });
  return count;
}

export function broadcastToTenant(tenantId: string, event: Record<string, unknown>, excludeUserId?: string) {
  clients.forEach((sockets, key) => {
    if (!key.startsWith(tenantId + ':')) return;
    const userId = key.split(':')[1];
    if (userId === excludeUserId) return;
    sockets.forEach(ws => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(event));
      }
    });
  });
}

export function broadcastToBoard(tenantId: string, boardId: string, event: Record<string, unknown>, excludeUserId?: string) {
  const roomKey = `${tenantId}:board:${boardId}`;
  const userIds = boardRooms.get(roomKey);
  if (!userIds || userIds.size === 0) {
    // Fall back to tenant-wide broadcast if no one has subscribed yet
    broadcastToTenant(tenantId, event, excludeUserId);
    return;
  }
  userIds.forEach(userId => {
    if (userId === excludeUserId) return;
    broadcastToUser(tenantId, userId, event);
  });
}

export function broadcastToUser(tenantId: string, userId: string, event: Record<string, unknown>) {
  const key = `${tenantId}:${userId}`;
  clients.get(key)?.forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
    }
  });
}

export async function broadcastToChannel(
  tenantId: string,
  channelId: string,
  event: Record<string, unknown>,
  excludeUserId?: string
) {
  try {
    const { rows } = await query(
      'SELECT user_id FROM channel_members WHERE channel_id = $1', [channelId]
    );
    rows.forEach(row => {
      if (row.user_id === excludeUserId) return;
      broadcastToUser(tenantId, row.user_id, event);
    });
  } catch (err) {
    console.error('broadcastToChannel error:', err);
  }
}

async function updatePresence(userId: string, tenantId: string, status: string) {
  try {
    await query(
      'UPDATE users SET presence = $1, last_active_at = NOW() WHERE id = $2',
      [status, userId]
    );
    broadcastToTenant(tenantId, {
      type: 'presence.update',
      payload: { user_id: userId, status },
    }, userId);
  } catch (err) {
    console.error('updatePresence error:', err);
  }
}
