import { apiClient, tokenStorage } from "./apiClient";
import { syncService } from "./syncService";

const API_BASE_URL = ((import.meta as any).env?.VITE_API_URL || "http://localhost:3001").replace(
  /\/$/,
  "",
);

const BACKOFF_MS = [1000, 2000, 5000, 15000];

let controller: AbortController | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let running = false;
let attempt = 0;

function scheduleSyncDebounced() {
  if (debounceTimer) return;
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    syncService.syncFromBackend().catch(() => {});
  }, 500);
}

function scheduleReconnect() {
  if (!running || reconnectTimer) return;
  const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
  attempt++;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (running) connect();
  }, delay);
}

async function connect() {
  if (typeof window === "undefined" || !running) return;

  const token = tokenStorage.getAccessToken();
  if (!token) {
    scheduleReconnect();
    return;
  }

  controller?.abort();
  controller = new AbortController();

  try {
    const res = await fetch(`${API_BASE_URL}/events`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "text/event-stream",
      },
      signal: controller.signal,
    });

    if (res.status === 401) {
      // Trigger existing apiClient refresh logic, then reconnect
      await apiClient("/auth/me").catch(() => null);
      if (running) scheduleReconnect();
      return;
    }

    if (!res.ok || !res.body) {
      scheduleReconnect();
      return;
    }

    // Connected successfully
    attempt = 0;
    syncService.syncFromBackend().catch(() => {});

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (running) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";

      for (const block of blocks) {
        if (!block.trim()) continue;
        let eventName = "message";
        let data = "";
        for (const line of block.split(/\r?\n/)) {
          if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            data += (data ? "\n" : "") + line.slice(5).trim();
          }
        }

        if (eventName === "tasks-changed" || eventName === "notifications-changed") {
          scheduleSyncDebounced();
        }
      }
    }

    if (running) scheduleReconnect();
  } catch (err: any) {
    if (err?.name === "AbortError") return;
    if (running) scheduleReconnect();
  }
}

export const eventService = {
  start() {
    if (typeof window === "undefined") return;
    if (running) return;
    running = true;
    attempt = 0;
    connect();
  },

  stop() {
    running = false;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (controller) {
      controller.abort();
      controller = null;
    }
  },
};
