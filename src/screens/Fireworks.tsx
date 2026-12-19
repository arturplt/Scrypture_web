import { useAppState } from '../data/hooks'
import { navigate } from '../router'
import { Studio } from '../fireworks/Studio'

export function Fireworks() {
  const volume = useAppState(s => s.settings.volume)
  return <Studio volume={volume} exit={() => navigate('/apps')} />
}
