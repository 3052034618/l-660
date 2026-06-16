import { Server as SocketIOServer, Socket } from 'socket.io';
import { NotificationModel } from '../models';
import { Notification } from '../types';
import { createServer } from 'http';

class NotificationService {
  private io: SocketIOServer | null = null;
  private userSockets: Map<string, Set<string>> = new Map();

  init(httpServer: ReturnType<typeof createServer>) {
    this.io = new SocketIOServer(httpServer, {
      cors: { origin: '*' }
    });

    this.io.on('connection', (socket: Socket) => {
      const userId = socket.handshake.query.userId as string;
      if (userId) {
        this.registerUser(userId, socket.id);
      }

      socket.on('disconnect', () => {
        if (userId) {
          this.unregisterUser(userId, socket.id);
        }
      });
    });
  }

  private registerUser(userId: string, socketId: string) {
    if (!this.userSockets.has(userId)) {
      this.userSockets.set(userId, new Set());
    }
    this.userSockets.get(userId)!.add(socketId);
  }

  private unregisterUser(userId: string, socketId: string) {
    const sockets = this.userSockets.get(userId);
    if (sockets) {
      sockets.delete(socketId);
      if (sockets.size === 0) {
        this.userSockets.delete(userId);
      }
    }
  }

  async pushToUser(
    userId: string,
    data: Omit<Notification, 'id' | 'createdAt' | 'read'> & { read?: boolean }
  ): Promise<Notification> {
    const notification = NotificationModel.create(data);

    const userSocketIds = this.userSockets.get(userId);
    if (userSocketIds && this.io) {
      userSocketIds.forEach(socketId => {
        this.io!.to(socketId).emit('notification', notification);
      });
    }

    return notification;
  }

  async pushToUsers(
    userIds: string[],
    data: Omit<Notification, 'id' | 'createdAt' | 'read' | 'userId'> & { read?: boolean }
  ): Promise<Notification[]> {
    const notifications: Notification[] = [];
    for (const userId of userIds) {
      const notif = await this.pushToUser(userId, { ...data, userId });
      notifications.push(notif);
    }
    return notifications;
  }

  broadcast(event: string, data: any) {
    if (this.io) {
      this.io.emit(event, data);
    }
  }
}

export const notificationService = new NotificationService();
