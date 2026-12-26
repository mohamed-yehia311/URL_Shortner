export interface ErrorDetail {
  field: string
  message: string
}


export class AppError extends Error {
  readonly statusCode: number
  readonly code: string
  readonly details: ErrorDetail[]

  constructor(statusCode: number, code: string, message: string, details: ErrorDetail[] = []) {
    super(message)
    this.name = 'AppError'
    this.statusCode = statusCode
    this.code = code
    this.details = details
  }
}

export const PG_UNIQUE_VIOLATION = '23505'
export const PG_FOREIGN_KEY_VIOLATION = '23503'

export function isPgError(error: unknown, code: string): error is Error & { code: string; constraint?: string } {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === code
}
