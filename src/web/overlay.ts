import { createAvatar } from './avatar'
import { connect } from './net'

const avatar = createAvatar(document.querySelector('canvas')!, 1, (notice) => notice && console.warn(notice))

connect({
  open: () => avatar.reset(),
  message: (m) => {
    if (m.type === 'config') avatar.setConfig(m.config)
    if (m.type === 'state') avatar.setState(m.state)
  },
})
