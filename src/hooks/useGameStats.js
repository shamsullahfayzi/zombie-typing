import { useCallback, useRef, useState } from 'react'
import { typingTime } from '../score'

const START = { elapsed: 0, correctChars: 0, mistakes: 0, streak: 0, bestStreak: 0, kills: 0 }

// Typing stats, updated once per key press. Time comes from the presses themselves,
// so no timer runs and the numbers do not depend on the frame rate.
export function useGameStats() {
    const [stats, setStats] = useState(START)
    const lastRef = useRef(null) // time of the previous press, ms

    const press = useCallback((correct, killed) => {
        const now = performance.now()
        const gap = typingTime(lastRef.current, now)
        lastRef.current = now
        setStats(s => {
            const streak = correct ? s.streak + 1 : 0
            return {
                elapsed: s.elapsed + gap,
                correctChars: s.correctChars + (correct ? 1 : 0),
                mistakes: s.mistakes + (correct ? 0 : 1),
                streak,
                bestStreak: Math.max(s.bestStreak, streak),
                kills: s.kills + (killed ? 1 : 0),
            }
        })
    }, [])
    const stopClock = useCallback(() => { lastRef.current = null }, []) // after a pause
    return { ...stats, press, stopClock }
}
