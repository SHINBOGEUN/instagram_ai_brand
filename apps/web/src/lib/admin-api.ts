/**
 * Server-proxied admin API calls (secrets stay on Next.js server).
 * Browser never embeds ADMIN_BASIC_PASSWORD.
 */
export async function adminApi<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`/api/admin${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    let message = `Admin API failed: ${response.status} ${path}`;
    try {
      const body = (await response.json()) as {
        message?: string | string[];
        error?: string;
      };
      if (Array.isArray(body.message)) message = body.message.join(", ");
      else if (body.message) message = body.message;
      else if (body.error) message = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
