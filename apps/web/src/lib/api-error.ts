import { problemDetailsSchema } from 'shared';

/**
 * Error and query-string helpers shared by the server client (`api.ts`) and
 * the browser client (`api-client.ts`) — kept apart so browser code never
 * imports the server client.
 */

export class ApiError extends Error {
  readonly status?: number;
  /** RFC 7807 `type` slug (e.g. "movie-not-eligible") when the API returned one — see docs/04-API-CONTRATO.md. */
  readonly problemType?: string;

  constructor(
    message: string,
    options?: { status?: number; problemType?: string; cause?: unknown },
  ) {
    super(message, { cause: options?.cause });
    this.name = 'ApiError';
    this.status = options?.status;
    this.problemType = options?.problemType;
  }

  is(problemType: string): boolean {
    return this.problemType === problemType;
  }
}

/** Shared by the server and browser clients — turns a non-2xx response into an `ApiError` carrying the RFC 7807 type. */
export async function toApiError(response: Response, path: string): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => null);
  const problem = problemDetailsSchema.safeParse(body);
  return new ApiError(
    problem.success ? problem.data.detail : `API returned ${response.status} for ${path}.`,
    {
      status: response.status,
      problemType: problem.success ? problem.data.type.split('/').pop() : undefined,
    },
  );
}

export function query(params: Record<string, string | number | undefined>): string {
  const usp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') usp.set(key, String(value));
  }
  const qs = usp.toString();
  return qs ? `?${qs}` : '';
}
