// The question that follows you: over the tab bar on every screen but the Nag tab itself. It waits
// while you train, while a sheet or dialog is open and while you type, then comes straight back.
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { cfgOf, currentQuestion, nagDay } from '../lib/nag.js'
import { startNags, tasksOn } from '../lib/nag-phone.js'
import { tourState } from '../lib/tour.js'
import NagAsk from './NagAsk.jsx'

export function useNow(every = 20000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const id = setInterval(tick, every)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [every])
  return now
}
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')

export default function NagPop({ ready }) {
  const nav = useNavigate()
  const loc = useLocation()
  const S = useStore(s => s.S)
  const sheets = useUI(s => s.sheets.length)
  const resting = useUI(s => !!s.timer)
  const tick = useNow()
  const now = Math.max(tick, Date.now())
  // Set up, but never asked how annoying it may be: that comes first.
  const fresh = ready && !S.nag?.cfg && !S.active
  useEffect(() => { if (fresh) nav('/nag', { replace: true }) }, [fresh]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ready) return
    return startNags({ get: useStore.getState, go: p => { useUI.getState().closeAll(); nav(p) }, say: m => useUI.getState().toast(m) }, useStore.subscribe)
  }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const cfg = cfgOf(S)
  if (!ready || !cfg || S.active || sheets || resting || loc.pathname.startsWith('/nag') || loc.pathname === '/workout' || tourState() || typing()) return null
  const iso = nagDay(cfg, now)
  const task = currentQuestion(tasksOn(S, iso), S, iso, now)
  if (!task) return null
  return <div className="nag-pop" role="region" aria-label="NagFit is asking"><NagAsk task={task} iso={iso} now={now} compact /></div>
}
