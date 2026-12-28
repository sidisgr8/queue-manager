import { useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  NotificationView,
  QueueView,
  ServerToClientEvents,
} from "@queuesys/contracts";
import { SOCKET_URL } from "../api/client";

interface UseQueueSocketOptions {
  accessToken: string | null;
  tenantId: string | null;
  queueIds: string[];
  onQueueUpdated: (queue: QueueView) => void;
  onQueueDeleted: (queueId: string) => void;
  onCatalogChanged?: () => void;
  onNotification: (notification: NotificationView) => void;
  onReconnect: () => void;
  onConnectionChange: (connected: boolean) => void;
}

export function useQueueSocket({
  accessToken,
  tenantId,
  queueIds,
  onQueueUpdated,
  onQueueDeleted,
  onCatalogChanged,
  onNotification,
  onReconnect,
  onConnectionChange,
}: UseQueueSocketOptions): void {
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);
  const queueIdsKey = queueIds.join(",");

  useEffect(() => {
    if (!accessToken) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      onConnectionChange(false);
      return;
    }

    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(SOCKET_URL, {
      auth: { token: accessToken },
      reconnection: true,
    });
    socketRef.current = socket;

    let firstConnect = true;
    socket.on("connect", () => {
      onConnectionChange(true);
      if (tenantId) socket.emit("tenant:subscribe", tenantId);
      for (const id of queueIdsKey ? queueIdsKey.split(",") : []) {
        socket.emit("queue:subscribe", id);
      }
      if (!firstConnect) onReconnect();
      firstConnect = false;
    });

    socket.on("disconnect", () => onConnectionChange(false));
    socket.on("queue:updated", ({ queue }) => onQueueUpdated(queue));
    socket.on("queue:deleted", ({ queueId }) => onQueueDeleted(queueId));
    socket.on("catalog:changed", () => onCatalogChanged?.());
    socket.on("notification:new", ({ notification }) => onNotification(notification));

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, tenantId]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    for (const id of queueIdsKey ? queueIdsKey.split(",") : []) {
      socket.emit("queue:subscribe", id);
    }
  }, [queueIdsKey]);
}
