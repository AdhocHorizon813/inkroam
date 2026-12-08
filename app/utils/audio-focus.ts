// Only the current player is retained. Its pause handler can also cancel a
// pending asynchronous track load before that load starts playing.
let current: (() => void) | undefined

export function claimAudioFocus(pause: () => void) {
  if (current !== pause) current?.()
  current = pause
}

export function releaseAudioFocus(pause: () => void) {
  if (current === pause) current = undefined
}
