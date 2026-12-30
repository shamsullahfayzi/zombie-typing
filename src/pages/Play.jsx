import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { generate } from 'random-words'
import Icon from '../components/Icon'
import { useGame } from '../context/GameSettingsContext'
import { useGameStats } from '../hooks/useGameStats'
import { useStage } from '../stage/useStage'
import { isRtl } from '../translations'
import { postScore, saveScore } from '../leaderboard'
import { summarize } from '../score'
import { lesson } from '../lesson'
import {
    CHARGE_FULL, advance, createHorde, escapeDamage, findTarget, isVisible, letterFromKey, pushBack, stackLabels,
    waveRules, wordLengths,
} from '../horde'
import * as audio from '../audio'

const LABEL_HEIGHT = 34

const WAVE_HEAL = 10

const wordMaker = ({ difficulty, lengths }) => (type) => {
    const [minLength, maxLength] = wordLengths(type, difficulty, lengths)
    const wordsPerString = difficulty === 3 && type !== 'runner' && !lengths ? 2 : 1
    return generate({ exactly: 1, minLength, maxLength, wordsPerString })[0]
}

function makeHorde(settings, wave, firstId) {
    const { mode, count, difficulty, types } = settings
    const rules = mode === 'waves' ? waveRules(wave) : { count }
    return createHorde(rules.count, difficulty, wordMaker(settings), { types, speed: rules.speed, firstId })
}

// Three short lessons. These zombies stop on the road, so nobody can lose here.
const LESSONS = [['mail'], ['stamp', 'parcel'], ['late', 'note', 'zone']]
const makeLesson = (step) => LESSONS[step].map((text, i) => ({
    id: step * 10 + i + 1, type: 'walker', text, progress: 0,
    x: -2 - i * 9, stop: 48 - i * 13, lane: [0, -2.6, 2.6][i], velocity: 16,
}))

// The first visit starts with the lessons, then the real game mounts fresh.
const Play = () => {
    const { settings, update } = useGame()
    const tutorial = !settings.tutorialDone
    return <Round key={tutorial ? 'tutorial' : 'game'} tutorial={tutorial} onTutorialDone={() => update({ tutorialDone: true })} />
}

const Round = ({ tutorial, onTutorialDone }) => {
    const navigate = useNavigate()
    const { character, settings, update, language, t } = useGame()
    const { difficulty, count, muted } = settings
    const waves = settings.mode === 'waves' && !tutorial
    const stage = useStage('play')

    const [phase, setPhase] = useState('playing') // playing | paused | won | lost
    const [zombies, setZombies] = useState(() => (tutorial ? makeLesson(0) : makeHorde(settings, 1, 1)))
    const [targetId, setTargetId] = useState(null)
    const [health, setHealth] = useState(100)
    const [charge, setCharge] = useState(0)
    const [level, setLevel] = useState(1) // wave number, or tutorial lesson
    const [sending, setSending] = useState(false)

    // The refs are the live game state. Positions change every frame and go straight
    // to the 3D scene; React only re-renders when a word, a zombie or the HUD changes.
    const zombiesRef = useRef(zombies)
    const targetRef = useRef(null)
    const healthRef = useRef(100)
    const chargeRef = useRef(0)
    const levelRef = useRef(1)
    const lettersRef = useRef({}) // per letter: hits, misses, typing time
    const lastHitRef = useRef(null)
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

    // the road is clear: next lesson, next wave, or the end
    const roadClear = () => {
        const next = levelRef.current + 1
        if (tutorial ? next > LESSONS.length : !waves) {
            if (tutorial) { onTutorialDone(); return }
            audio.play('won')
            setPhase('won')
            return
        }
        levelRef.current = next
        setLevel(next)
        // ids keep counting up, so a new zombie is never mistaken for an old one
        updateZombies(tutorial ? makeLesson(next - 1) : makeHorde(settings, next, next * 100))
        if (tutorial && next === LESSONS.length) updateCharge(CHARGE_FULL)
        if (waves) {
            healthRef.current = Math.min(100, healthRef.current + WAVE_HEAL)
            setHealth(healthRef.current)
            audio.play('won')
        }
    }
    const roadClearRef = useRef(roadClear)
    useEffect(() => { roadClearRef.current = roadClear })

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
            for (const z of alive) if (z.stop) z.x = Math.min(z.x, z.stop) // tutorial
            zombiesRef.current = alive
            if (escaped.length > 0) {
                setZombies(alive)
                if (escaped.some(z => z.id === targetRef.current)) selectTarget(null)
                const damage = escaped.reduce((sum, z) => sum + escapeDamage(waves ? 10 : count, difficulty, z.type), 0)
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
                roadClearRef.current()
            }
        })
        return () => stage.setTick(null)
    }, [stage, phase, waves, count, difficulty])

    // leaving the window pauses instead of letting the horde walk in
    useEffect(() => {
        const pause = () => setPhase(p => (p === 'playing' ? 'paused' : p))
        window.addEventListener('blur', pause)
        return () => window.removeEventListener('blur', pause)
    }, [])

    const letterLog = (letter) => (lettersRef.current[letter] ??= { hits: 0, misses: 0, time: 0, timed: 0 })

    const fireAt = (target) => {
        const log = letterLog(target.text[target.progress])
        const now = performance.now()
        log.hits++
        // pace is measured inside a word only; finding the next zombie is not typing
        if (target.progress > 0 && lastHitRef.current) {
            log.time += now - lastHitRef.current
            log.timed++
        }
        lastHitRef.current = now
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
        if (phase !== 'playing' || e.target.closest?.('.lesson')) return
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
            letterLog(locked.text[locked.progress]).misses++
            lastHitRef.current = null
        }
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

    const handleSaveScore = async e => {
        e.preventDefault()
        const name = nameRef.current?.value.trim()
        if (!name || savedRef.current) return
        savedRef.current = true
        const record = {
            name, difficulty, mode: settings.mode, result: phase,
            chars: stats.correctChars, mistakes: stats.mistakes, seconds: Number(stats.elapsed.toFixed(2)),
            kills: stats.kills, wave: waves ? level : 1,
        }
        update({ name })
        const state = { latestId: saveScore(record).id, mode: settings.mode }
        if (settings.online) {
            setSending(true)
            try { state.onlineId = await postScore(record) } catch { state.onlineFailed = true }
        }
        navigate('/leaderboard', { state })
    }

    const ready = charge === CHARGE_FULL
    const killText = waves ? stats.kills : `${stats.kills}/${count}`
    const { score } = summarize({ chars: stats.correctChars, mistakes: stats.mistakes, seconds: stats.elapsed, difficulty })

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
                    <button className="btn icon" aria-label={t('music')} aria-pressed={!muted} onClick={() => update({ muted: !muted })}>
                        <Icon name={muted ? 'muted' : 'sound'} />
                    </button>
                    <button className="btn icon" aria-label={t('paused')} onClick={() => setPhase('paused')}><Icon name="pause" /></button>
                </div>
                {!tutorial && <dl className="readout">
                    {waves && <Stat label={t('wave')} value={level} />}
                    <Stat label={t('kills')} value={killText} />
                    <Stat label={t('wpm')} value={stats.wpm} />
                    <Stat label={t('accuracy')} value={`${stats.accuracy}%`} />
                </dl>}
            </div>

            <div className="dash" inert={phase !== 'playing'}>
                <Meter label={t('barricade')} value={health} max={100} className={health <= 30 ? 'health low' : 'health'} text={health} />
                {stats.streak >= 5 && <div key={stats.streak} className="streak" dir="ltr">×{stats.streak}</div>}
                <Meter
                    label={t('shockwave')} value={charge} max={CHARGE_FULL}
                    className={ready ? 'charge ready' : 'charge'} text={ready ? t('pressEnter') : `${charge}/${CHARGE_FULL}`}
                />
            </div>

            {waves && phase === 'playing' && <p key={level} className="banner" role="status">{t('wave')} <span dir="ltr">{level}</span></p>}

            {tutorial && phase === 'playing' && (
                <section className="lesson" role="status">
                    <p>{t(level === 3 && !ready ? 'lessonDone' : `lesson${level}`)}</p>
                    <button className="btn" onClick={onTutorialDone}>{t('skipTutorial')}</button>
                </section>
            )}

            {!tutorial && !waves && stats.correctChars === 0 && phase === 'playing' && <p className="hint">{t('playHint')}</p>}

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
                            <Stat label={t('points')} value={score} />
                            {waves && <Stat label={t('wave')} value={level} />}
                            <Stat label={t('wpm')} value={stats.wpm} />
                            <Stat label={t('accuracy')} value={`${stats.accuracy}%`} />
                            <Stat label={t('kills')} value={killText} />
                            <Stat label={t('mistakes')} value={stats.mistakes} />
                            <Stat label={t('time')} value={`${Math.floor(stats.elapsed)}s`} />
                        </dl>
                        <Lesson letters={lettersRef} accuracy={stats.accuracy} t={t} />
                        <form onSubmit={handleSaveScore}>
                            <label htmlFor="player-name">{t('name')}</label>
                            <div className="row">
                                <input id="player-name" ref={nameRef} type="text" defaultValue={settings.name} maxLength={22} autoComplete="off" spellCheck="false" autoFocus />
                                <button type="submit" className="btn primary" disabled={sending || stats.correctChars === 0}>{t(sending ? 'sending' : 'saveScore')}</button>
                            </div>
                            <label className="check">
                                <input type="checkbox" checked={settings.online} onChange={e => update({ online: e.target.checked })} />
                                <span>{t('postOnline')}</span>
                            </label>
                        </form>
                        <button className="btn" onClick={() => navigate('/gameSettings')}>{t('playAgain')}</button>
                    </section>
                </div>
            )}
        </main>
    )
}

// what to practise next, from this round's own keystrokes
const Lesson = ({ letters, accuracy, t }) => {
    const [{ missed, slow, tip }] = useState(() => lesson(letters.current, accuracy))
    return (
        <div className="teach">
            <p>{t(tip)}</p>
            {missed.length > 0 && <p><span>{t('missedLetters')}</span> <span className="keys" dir="ltr">{missed.map(m => <kbd key={m.letter}>{m.letter === ' ' ? '␣' : m.letter}<small>×{m.misses}</small></kbd>)}</span></p>}
            {slow.length > 0 && <p><span>{t('slowLetters')}</span> <span className="keys" dir="ltr">{slow.map(l => <kbd key={l}>{l === ' ' ? '␣' : l}</kbd>)}</span></p>}
        </div>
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
