export interface SseClient {
  userId: string;
  role: "admin" | "employee";
  send: (event: string, data: string) => void | Promise<void>;
}

export interface BroadcastEvent {
  type: string;
  taskId?: string;
  employeeId?: string;
  audience?: string;
}

const clients = new Set<SseClient>();

export function addSseClient(client: SseClient): () => void {
  clients.add(client);
  return () => {
    clients.delete(client);
  };
}

export function broadcast(event: BroadcastEvent): void {
  const payload = JSON.stringify(event);
  for (const client of clients) {
    const isAdmin = client.role === "admin";
    const isTargetEmployee =
      client.role === "employee" &&
      (event.audience === client.userId ||
        ((event.audience === undefined || event.audience === "all") &&
          (!event.employeeId || event.employeeId === client.userId)));

    if (!isAdmin && !isTargetEmployee) continue;

    try {
      const res = client.send(event.type, payload);
      if (res && typeof (res as Promise<void>).catch === "function") {
        (res as Promise<void>).catch(() => {
          clients.delete(client);
        });
      }
    } catch {
      clients.delete(client);
    }
  }
}
