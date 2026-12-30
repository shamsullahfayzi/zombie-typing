import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { generate } from 'random-words'
import Icon from '../components/Icon'
import { useGame } from '../context/GameSettingsContext'
import { useGameStats } from '../hooks/useGameStats'
import { useStage } from '../stage/useStage'
import { isRtl } from '../translations'
import { saveScore } from '../leaderboard'
import {
    CHARGE_FULL, advance, createHorde, escapeDamage, findTarget, isVisible, letterFromKey, pushBack, stackLabels,
} from '../horde'
import * as audio from '../audio'

const LABEL_HEIGHT = 34

const wordMaker = (difficulty) => (type) => {
    const [minLength, maxLength] = {
        runner: [3, 4],
        walker: [difficulty + 2, difficulty === 1 ? 5 : 6],
        brute: [7, 9],
    }[type]
    const wordsPerString = difficulty === 3 && type !== 'runner' ? 2 : 1
    return generate({ exactly: 1, minLength, maxLength, wordsPerString })[0]
}

const Play = () => {
    const navigate = useNavigate()
    const { character, difficulity, zombiesCount, backgroundMusic, toggleBackground, language, t } = useGame()
    const stage = useStage('play')

    const [phase, setPhase] = useState('playing') // playing | paused | won | lost
    const [zombies, setZombies] = useState(() => createHorde(zombiesCount, difficulity, wordMaker(difficulity)))
    const [targetId, setTargetId] = useState(null)
    const [health, setHealth] = useState(100)
    const [charge, setCharge] = useState(0)

    // The refs are the live game state. Positions change every frame and go straight
    // to the 3D scene; React only re-renders when a word, a zombie or the HUD changes.
    const zombiesRef = useRef(zombies)
    const targetRef = useRef(null)
    const healthRef = useRef(100)
    const chargeRef = useRef(0)
    const savedRef = useRef(false)
    const nameRef = useRef(null)
    const labelsRef = useRef(null)
    const hurtRef = useRef(null)

    const isOver = phase === 'won' || phase === 'lost'
    // clock only ticks while actively typing a selected zombie
    const stats = useGameStats(phase === 'playing' && targetId !== null)

    const updateZombies = (next) => {
        zombiesRef.current = next
        setZombies(next)
    }

    const selectTarget = (id) => {
        targetRef.current = id
        setTargetId(id)
    }

    const updateCharge = (value) => {
        chargeRef.current = Math.min(CHARGE_FULL, value)
        setCharge(chargeRef.current)
    }

    useEffect(() => {
        audio.setInGame(phase === 'playing')
        return () => audio.setInGame(false)
    }, [phase])

    // the game loop, run by the 3D scene once per frame
    useEffect(() => {
        stage.setFrozen(phase === 'paused')
        stage.setMood(phase === 'won' || phase === 'lost' ? phase : 'idle')
        if (phase !== 'playing') return

        const placeLabels = () => {
            const spots = []
            const nearestFirst = [...zombiesRef.current].sort((a, b) => b.x - a.x)
            for (const z of nearestFirst) {
                const at = isVisible(z) && stage.labelPoint(z.id)
                // width from the letter count: measuring the DOM every frame is slow
                if (at) spots.push({ id: z.id, x: at.x, y: at.y, w: z.text.length * 11.5 + 36 })
            }
            const placed = new Map(stackLabels(spots, LABEL_HEIGHT).map(s => [s.id, s]))
            for (const el of labelsRef.current.children) {
                const spot = placed.get(Number(el.dataset.id))
                el.style.visibility = spot ? 'visible' : 'hidden'
                if (spot) el.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px) translate(-50%, -100%)`
            }
        }

        stage.setTick((dt) => {
            const { alive, escaped } = advance(zombiesRef.current, dt)
            zombiesRef.current = alive
            if (escaped.length > 0) {
                setZombies(alive)
                if (escaped.some(z => z.id === targetRef.current)) selectTarget(null)
                const damage = escaped.reduce((sum, z) => sum + escapeDamage(zombiesCount, difficulity, z.type), 0)
                healthRef.current = Math.max(0, healthRef.current - damage)
                setHealth(healthRef.current)
                escaped.forEach(z => stage.hurt(z.id))
                audio.play('hurt')
                hurtRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600 })
            }
            stage.sync(alive)
            placeLabels()

            if (healthRef.current <= 0) {
                audio.play('lost')
                setPhase('lost')
            } else if (alive.length === 0) {
                audio.play('won')
                setPhase('won')
            }
        })
        return () => stage.setTick(null)
    }, [stage, phase, zombiesCount, difficulity])

    // leaving the window pauses instead of letting the horde walk in
    useEffect(() => {
        const pause = () => setPhase(p => (p === 'playing' ? 'paused' : p))
        window.addEventListener('blur', pause)
        return () => window.removeEventListener('blur', pause)
    }, [])

    const fireAt = (target) => {
        const killed = target.progress + 1 === target.text.length
        stage.fire(target.id, killed)
        audio.play(character.fireEffect)
        stats.addCorrect()
        updateCharge(chargeRef.current + 1)

        if (!killed) {
            updateZombies(zombiesRef.current.map(z => (z.id === target.id ? { ...z, progress: z.progress + 1 } : z)))
            selectTarget(target.id)
            return
        }
        updateZombies(zombiesRef.current.filter(z => z.id !== target.id))
        selectTarget(null)
        stats.addKill()
        audio.play('kill')
    }

    const releaseBlast = () => {
        if (chargeRef.current < CHARGE_FULL) return
        updateCharge(0)
        updateZombies(pushBack(zombiesRef.current))
        stage.blast()
        audio.play('blast')
    }

    const handleKey = (e) => {
        if (isOver) return
        if (e.key === 'Escape') {
            if (!e.repeat) setPhase(phase === 'paused' ? 'playing' : 'paused')
            return
        }
        if (phase !== 'playing') return
        if (e.key === 'Enter') { e.preventDefault(); releaseBlast(); return }
        if (e.key === 'Backspace') { selectTarget(null); return }

        const letter = letterFromKey(e)
        if (!letter) return
        // keeps space from pressing a HUD button, and the winning letter out of the name field
        e.preventDefault()

        const locked = zombiesRef.current.find(z => z.id === targetRef.current)
        const target = locked
            ? (locked.text[locked.progress] === letter ? locked : null)
            : findTarget(zombiesRef.current, letter)
        if (target) { fireAt(target); return }

        audio.play('wrong')
        stats.addMistake()
        if (locked) {
            document.querySelector(`[data-id="${locked.id}"] .tag`)?.animate(
                [0, 6, -5, 3, 0].map(x => ({ translate: `${x}px 0` })), { duration: 180 }
            )
        }
    }

    // re-subscribed each render so the handler always sees the current phase
    useEffect(() => {
        window.addEventListener('keydown', handleKey)
        return () => window.removeEventListener('keydown', handleKey)
    })

    const handleSaveScore = e => {
        e.preventDefault()
        const name = nameRef.current?.value.trim()
        if (!name || savedRef.current) return
        savedRef.current = true
        const entry = saveScore({
            name,
            wpm: stats.wpm,
            accuracy: stats.accuracy,
            kills: stats.kills,
            mistakes: stats.mistakes,
            difficulty: difficulity,
            result: phase,
        })
        navigate('/leaderboard', { state: { latestId: entry.id } })
    }

    const ready = charge === CHARGE_FULL

    return (
        <main className="screen play" dir={isRtl(language) ? 'rtl' : 'ltr'}>
            <h1 className="sr-only">Zombie Typing</h1>
            <div ref={labelsRef} className="labels" dir="ltr">
                {!isOver && zombies.map(z => (
                    <div key={z.id} data-id={z.id} className="label" style={{ visibility: 'hidden', zIndex: z.id === targetId ? 2 : 1 }}>
                        <span className={`tag ${z.type} ${z.id === targetId ? 'targeted' : ''}`}>
                            <s>{z.text.slice(0, z.progress)}</s>{z.text.slice(z.progress)}
                        </span>
                    </div>
                ))}
            </div>

            <div ref={hurtRef} className="hurt" />

            <div className="hud" inert={phase !== 'playing'}>
                <div className="row">
                    <button className="btn icon" aria-label={t('music')} aria-pressed={backgroundMusic} onClick={toggleBackground}>
                        <Icon name={backgroundMusic ? 'sound' : 'muted'} />
                    </button>
                    <button className="btn icon" aria-label={t('paused')} onClick={() => setPhase('paused')}><Icon name="pause" /></button>
                </div>
                <dl className="readout">
                    <Stat label={t('kills')} value={`${stats.kills}/${zombiesCount}`} />
                    <Stat label={t('wpm')} value={stats.wpm} />
                    <Stat label={t('accuracy')} value={`${stats.accuracy}%`} />
                </dl>
            </div>

            <div className="dash" inert={phase !== 'playing'}>
                <Meter label={t('barricade')} value={health} max={100} className={health <= 30 ? 'health low' : 'health'} text={health} />
                {stats.streak >= 5 && <div key={stats.streak} className="streak" dir="ltr">×{stats.streak}</div>}
                <Meter
                    label={t('shockwave')} value={charge} max={CHARGE_FULL}
                    className={ready ? 'charge ready' : 'charge'} text={ready ? t('pressEnter') : `${charge}/${CHARGE_FULL}`}
                />
            </div>

            {stats.correctChars === 0 && phase === 'playing' && <p className="hint">{t('playHint')}</p>}

            {phase === 'paused' && (
                <div className="veil" role="dialog" aria-modal="true" aria-label={t('paused')}>
                    <section className="panel small">
                        <h2>{t('paused')}</h2>
                        <button autoFocus className="btn primary big" onClick={() => setPhase('playing')}><Icon name="play" />{t('resume')}</button>
                        <button className="btn" onClick={() => navigate('/gameSettings')}>{t('leaveGame')}</button>
                    </section>
                </div>
            )}

            {isOver && (
                <div className="veil result" role="dialog" aria-modal="true" aria-label={phase === 'won' ? t('youWon') : t('gameOver')}>
                    <section className="panel">
                        <h2>{phase === 'won' ? t('youWon') : t('gameOver')}</h2>
                        <dl className="readout">
                            <Stat label={t('wpm')} value={stats.wpm} />
                            <Stat label={t('accuracy')} value={`${stats.accuracy}%`} />
                            <Stat label={t('kills')} value={`${stats.kills}/${zombiesCount}`} />
                            <Stat label={t('mistakes')} value={stats.mistakes} />
                            <Stat label={t('time')} value={`${Math.floor(stats.elapsed)}s`} />
                        </dl>
                        <form onSubmit={handleSaveScore}>
                            <label htmlFor="player-name">{t('name')}</label>
                            <div className="row">
                                <input id="player-name" ref={nameRef} type="text" maxLength={22} autoComplete="off" spellCheck="false" autoFocus />
                                <button type="submit" className="btn primary">{t('saveScore')}</button>
                            </div>
                        </form>
                        <button className="btn" onClick={() => navigate('/gameSettings')}>{t('playAgain')}</button>
                    </section>
                </div>
            )}
        </main>
    )
}

const Stat = ({ label, value }) => (
    <div>
        <dt>{label}</dt>
        <dd dir="ltr">{value}</dd>
    </div>
)

const Meter = ({ label, value, max, text, className }) => (
    <div className={`meter ${className}`}>
        <div className="meter-head"><span>{label}</span><b dir="auto">{text}</b></div>
        <div className="meter-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
            <div style={{ transform: `scaleX(${value / max})` }} />
        </div>
    </div>
)

export default Play
