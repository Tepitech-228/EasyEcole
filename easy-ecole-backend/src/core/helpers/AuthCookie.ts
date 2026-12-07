import { Request, Response } from 'express'

export const AUTH_COOKIE_NAME = 'easy_ecole_session'

const authCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 10 * 60 * 60 * 1000
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, authCookieOptions)
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: authCookieOptions.secure,
    sameSite: authCookieOptions.sameSite,
    path: '/'
  })
}

export function getAuthCookie(req: Request): string | null {
  const cookieHeader = req.headers.cookie
  if (!cookieHeader) return null

  const entry = cookieHeader.split(';').map(value => value.trim())
    .find(value => value.startsWith(`${AUTH_COOKIE_NAME}=`))
  if (!entry) return null

  try {
    return decodeURIComponent(entry.slice(AUTH_COOKIE_NAME.length + 1)) || null
  } catch {
    return null
  }
}

export function isTrustedCookieRequest(req: Request): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) return true

  const originHeader = req.get('origin')
  if (!originHeader) return false

  const configuredOrigins = String(process.env.CORS_ORIGINS || process.env.CORS_ORIGIN || '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean)

  return configuredOrigins.includes(originHeader)
}
