type ApiSuccess<T> = {
  ok: true;
  data: T;
};

type ApiFailure = {
  ok: false;
  error?: {
    message?: string;
  };
};

export async function readApiData<T>(response: Response, fallback: string): Promise<T> {
  const result = (await response.json()) as ApiSuccess<T> | ApiFailure;
  if (!response.ok || !result.ok) {
    throw new Error(result.ok ? fallback : (result.error?.message ?? fallback));
  }
  return result.data;
}

export function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
