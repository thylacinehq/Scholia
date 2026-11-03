type EventHandler = (payload: Record<string, unknown>) => void;

class PulseWebSocket {
  private ws: WebSocket | null = null;
  private handlers = new Map<string, Set<EventHandler>>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelay = 1000;
  private token: string | null = null;
  private connected = false;

  connect(token: string) {
    this.token = token;
    this.reconnectDelay = 1000;
    this._connect();
  }

  private _connect() {
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
    }
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const host = window.location.host;
    this.ws = new WebSocket(`${protocol}://${host}/ws?token=${this.token}`);

    this.ws.onopen = () => {
      this.connected = true;
      this.reconnectDelay = 1000;
      this._emit('ws.connected', {});
    };

    this.ws.onmessage = (e) => {
      try {
        const { type, payload } = JSON.parse(e.data);
        this._emit(type, payload);
      } catch { /* ignore */ }
    };

    this.ws.onclose = () => {
      this.connected = false;
      this._emit('ws.disconnected', {});
      this._scheduleReconnect();
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  private _scheduleReconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      if (this.token) this._connect();
    }, this.reconnectDelay);
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, 30000);
  }

  disconnect() {
    this.token = null;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
  }

  send(type: string, payload: Record<string, unknown>) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, payload }));
    }
  }

  on(event: string, handler: EventHandler) {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event)!.add(handler);
    return () => this.handlers.get(event)?.delete(handler);
  }

  off(event: string, handler: EventHandler) {
    this.handlers.get(event)?.delete(handler);
  }

  private _emit(event: string, payload: Record<string, unknown>) {
    this.handlers.get(event)?.forEach(h => h(payload));
    this.handlers.get('*')?.forEach(h => h({ type: event, ...payload }));
  }

  isConnected() { return this.connected; }
}

export const wsClient = new PulseWebSocket();
export default wsClient;
