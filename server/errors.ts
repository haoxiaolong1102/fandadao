export class PublicError extends Error {
  constructor(
    message: string,
    public code = 400,
  ) {
    super(message)
  }
}
export function fail(message: string, code = 400): never {
  throw new PublicError(message, code)
}
