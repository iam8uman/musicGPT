const base = () => process.env.NEXT_PUBLIC_API_URL ?? "";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public body?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function parseJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function apiFetch(
  path: string,
  init: RequestInit & { accessToken?: string | null } = {}
): Promise<Response> {
  const { accessToken, headers, ...rest } = init;
  const h = new Headers(headers);
  if (accessToken) h.set("Authorization", `Bearer ${accessToken}`);
  h.set("Content-Type", h.get("Content-Type") ?? "application/json");
  return fetch(`${base()}${path}`, { ...rest, headers: h, credentials: "include" });
}

export async function apiJson<T>(
  path: string,
  init: RequestInit & { accessToken?: string | null } = {}
): Promise<T> {
  const res = await apiFetch(path, init);
  const data = (await parseJson(res)) as Record<string, unknown> | null;
  if (!res.ok) {
    const err = data?.error as { code?: string; message?: string } | undefined;
    throw new ApiError(
      res.status,
      err?.code ?? "HTTP_ERROR",
      err?.message ?? res.statusText,
      data
    );
  }
  return data as T;
}
