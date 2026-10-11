/** A readable message from anything thrown — for logs and RFC 7807 details. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
