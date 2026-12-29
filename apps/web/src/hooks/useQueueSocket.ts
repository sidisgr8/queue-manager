import { useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  NotificationView,
  QueueView,
  ServerToClientEvents,
} from "@queuesys/contracts";
import { getAccessToken, refreshSession, SOCKET_URL } from "../api/client";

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
  const latestQueueIdsRef = useRef(queueIds);
  latestQueueIdsRef.current = queueIds;

  // Store latest callbacks in refs so long-lived sockets never use stale closures
  const handlersRef = useRef({
    onQueueUpdated,
    onQueueDeleted,
    onCatalogChanged,
    onNotification,
    onReconnect,
    onConnectionChange,
  });
  handlersRef.current = {
    onQueueUpdated,
    onQueueDeleted,
    onCatalogChanged,
    onNotification,
    onReconnect,
    onConnectionChange,
  };

  useEffect(() => {
    if (!accessToken) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      handlersRef.current.onConnectionChange(false);
      return;
    }

    let refreshingAuth = false;
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(SOCKET_URL, {
      // Dynamic auth callback always reads the freshest access token on reconnect
      auth: (cb) => {
        cb({ token: getAccessToken() ?? accessToken });
      },
      reconnection: true,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 15_000,
    });
    socketRef.current = socket;

    let firstConnect = true;
    socket.on("connect", () => {
      handlersRef.current.onConnectionChange(true);
      if (tenantId) socket.emit("tenant:subscribe", tenantId);
      for (const id of latestQueueIdsRef.current) {
        socket.emit("queue:subscribe", id);
      }
      if (!firstConnect) handlersRef.current.onReconnect();
      firstConnect = false;
    });

    socket.on("disconnect", () => {
      handlersRef.current.onConnectionChange(false);
    });

    // When a tab sits idle past the 15-min JWT expiry, silently refresh and reconnect
    socket.on("connect_error", async (err) => {
      handlersRef.current.onConnectionChange(false);
      if (err.message === "UNAUTHORIZED" && !refreshingAuth) {
        refreshingAuth = true;
        try {
          const refreshed = await refreshSession();
          if (refreshed && socketRef.current === socket) {
            socket.auth = { token: refreshed.accessToken };
            socket.connect();
          }
        } finally {
          refreshingAuth = false;
        }
      }
    });

    socket.on("queue:updated", ({ queue }) => handlersRef.current.onQueueUpdated(queue));
    socket.on("queue:deleted", ({ queueId }) => handlersRef.current.onQueueDeleted(queueId));
    socket.on("catalog:changed", () => handlersRef.current.onCatalogChanged?.());
    socket.on("notification:new", ({ notification }) =>
      handlersRef.current.onNotification(notification),
    );

    // Reconnect and re-sync immediately when laptop wakes or user returns to the tab
    const handleWake = async () => {
      if (document.visibilityState !== "visible") return;
      const refreshed = await refreshSession();
      if (refreshed && socketRef.current === socket) {
        if (!socket.connected) {
          socket.auth = { token: refreshed.accessToken };
          socket.connect();
        }
      }
      handlersRef.current.onReconnect();
    };

    const handleOnline = () => {
      void handleWake();
    };

    document.addEventListener("visibilitychange", handleWake);
    window.addEventListener("online", handleOnline);

    return () => {
      document.removeEventListener("visibilitychange", handleWake);
      window.removeEventListener("online", handleOnline);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [accessToken, tenantId]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    for (const id of queueIdsKey ? queueIdsKey.split(",") : []) {
      socket.emit("queue:subscribe", id);
    }
  }, [queueIdsKey]);
}
