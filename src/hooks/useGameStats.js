import { useCallback, useEffect, useRef, useState } from 'react'

// Live typing stats. The clock runs only while `active` is true and freezes
// (does not reset) when it goes false, so the final numbers stay on the
// game-over / win screen.
export function useGameStats(active) {
    const [elapsed, setElapsed] = useState(0) // seconds, live
    const [correctChars, setCorrectChars] = useState(0)
    const [mistakes, setMistakes] = useState(0)
    const [streak, setStreak] = useState(0) // correct letters since the last mistake
    const [kills, setKills] = useState(0)
    const lastTickRef = useRef(null)

    // Accumulate elapsed ONLY while active (a zombie is being typed). Idle time
    // between words is not counted, so WPM reflects real typing, not standing still.
    useEffect(() => {
        if (!active) return
        lastTickRef.current = performance.now()
        const flush = () => {
            const now = performance.now()
            const delta = (now - lastTickRef.current) / 1000
            lastTickRef.current = now
            setElapsed(e => e + delta)
        }
        const id = setInterval(flush, 250)
        // flush on stop too, or up to 250ms per word goes uncounted and inflates WPM
        return () => { clearInterval(id); flush() }
    }, [active])

    const addCorrect = useCallback(() => { setCorrectChars(c => c + 1); setStreak(s => s + 1) }, [])
    const addMistake = useCallback(() => { setMistakes(m => m + 1); setStreak(0) }, [])
    const addKill = useCallback(() => setKills(k => k + 1), [])

    const minutes = elapsed / 60
    const wpm = minutes > 0 ? Math.round((correctChars / 5) / minutes) : 0
    const strokes = correctChars + mistakes
    const accuracy = strokes > 0 ? Math.round((correctChars / strokes) * 100) : 100

    return { elapsed, wpm, accuracy, correctChars, mistakes, streak, kills, addCorrect, addMistake, addKill }
}
