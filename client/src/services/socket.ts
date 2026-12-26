import { io, Socket } from 'socket.io-client';

class SocketService {
  private socket: Socket | null = null;
  private authToken: string | null = null;

  public setAuthToken(token: string | null) {
    this.authToken = token;
    if (this.socket) {
      this.socket.auth = token ? { token } : {};
      if (this.socket.connected) {
        this.socket.disconnect().connect();
      }
    }
  }

  public connect(token?: string | null): Socket {
    if (token !== undefined) {
      this.authToken = token;
    }

    if (this.socket) {
      this.socket.auth = this.authToken ? { token: this.authToken } : {};
      if (!this.socket.connected) {
        this.socket.connect();
      }
      return this.socket;
    }

    const socketUrl = import.meta.env.VITE_SOCKET_URL || '/';
    const socketPath = import.meta.env.VITE_SOCKET_PATH || '/socket.io';

    this.socket = io(socketUrl, {
      path: socketPath,
      transports: ['websocket', 'polling'],
      withCredentials: true,
      auth: this.authToken ? { token: this.authToken } : {},
      autoConnect: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1200,
    });

    return this.socket;
  }

  public getSocket(): Socket | null {
    return this.socket;
  }

  public disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}

export const socketService = new SocketService();
