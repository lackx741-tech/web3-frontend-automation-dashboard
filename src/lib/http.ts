export function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

export function errorJson(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export async function readJson<T>(request: Request): Promise<T> {
  return (await request.json()) as T;
}
