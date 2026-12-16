export const PORT = 8787

const HOSTS = [`127.0.0.1:${PORT}`, `localhost:${PORT}`]

export const allowedHost = (host: string | undefined) => !!host && HOSTS.includes(host)

export const allowedOrigin = (origin: string) => HOSTS.some((h) => origin === `http://${h}`)

/** Origin được phép vắng với HTTP thường, nhưng bắt buộc với WebSocket. */
export function allowedRequest(host: string | undefined, origin: string | undefined, websocket: boolean): boolean {
  if (!allowedHost(host)) return false
  if (origin === undefined) return !websocket
  return allowedOrigin(origin)
}
