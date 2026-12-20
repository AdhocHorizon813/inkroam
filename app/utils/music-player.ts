import type { InjectionKey, Ref } from 'vue'
import type MusicPlayer from '~/components/MusicPlayer.vue'

// The reader lives in a modal dialog. Share the app player's controls so
// the dialog can operate it without creating a second playback session.
export type PlayerControls = InstanceType<typeof MusicPlayer>
export const musicPlayerKey: InjectionKey<Readonly<Ref<PlayerControls | null>>> = Symbol('musicPlayer')
