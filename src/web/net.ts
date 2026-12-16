import type { ClientMessage, ServerMessage } from '../shared/types'

/** WebSocket tự nối lại. */
export function connect(handlers: {
  message: (message: ServerMessage) => void
  open?: () => void
  close?: () => void
}) {
  let socket: WebSocket
  const open = () => {
    socket = new WebSocket(`ws://${location.host}`)
    socket.onopen = () => handlers.open?.()
    socket.onmessage = (event) => handlers.message(JSON.parse(String(event.data)) as ServerMessage)
    socket.onclose = () => {
      handlers.close?.()
      setTimeout(open, 1000)
    }
  }
  open()
  return (message: ClientMessage) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }
}
