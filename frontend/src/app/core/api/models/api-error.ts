import { HttpErrorResponse } from '@angular/common/http';

/** The parts of an RFC 9457 problem response that the application uses. */
interface ProblemDetails {
  code?: string;
  errors?: Record<string, string[]>;
}

/** A failed request, reduced to what screens need to explain it. */
export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    /** The HTTP status, or 0 when the server could not be reached. */
    readonly status: number,
    /** A stable code: the server's own one, or a general one derived from the status. */
    readonly code: string,
    /** The names of the request fields that the server rejected. */
    readonly invalidFields: readonly string[] = [],
    options?: ErrorOptions,
  ) {
    super(`Request failed: ${code} (${status})`, options);
  }

  static from(response: HttpErrorResponse): ApiError {
    const problem = readProblem(response.error);

    return new ApiError(
      response.status,
      problem.code ?? codeForStatus(response.status),
      Object.keys(problem.errors ?? {}),
      { cause: response },
    );
  }
}

/** Proxies and crashed servers may answer with HTML or nothing at all. */
function readProblem(body: unknown): ProblemDetails {
  return typeof body === 'object' && body !== null ? body : {};
}

function codeForStatus(status: number): string {
  switch (status) {
    case 0:
      return 'network';
    case 400:
      return 'validation';
    case 401:
      return 'unauthorized';
    case 403:
      return 'forbidden';
    case 404:
      return 'not_found';
    case 429:
      return 'rate_limited';
    default:
      return status >= 500 ? 'server' : 'unknown';
  }
}
