import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { generate } from 'random-words'
import Icon from '../components/Icon'
import Options from '../components/Options'
import { useGame } from '../context/GameSettingsContext'
import { useGameStats } from '../hooks/useGameStats'
import { useStage } from '../stage/useStage'
import { postScore, saveScore } from '../leaderboard'
import { summarize } from '../score'
import { lesson } from '../lesson'
import {
    CHARGE_FULL, DANGER_X, advance, createHorde, escapeDamage, isVisible, letterFromKey, pushBack, resolveLetter,
    stackLabels, waveRules, wordLengths,
} from '../horde'
import * as audio from '../audio'

const LABEL_HEIGHT = 38
const STAMPS = 3 // kill marks on screen at once
const COMBO = 25 // letters in a row that ring the bell
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const panOf = (z) => z.lane / 5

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
    const [run, setRun] = useState(1)
    const tutorial = !settings.tutorialDone
    return (
        <Round
            key={tutorial ? 'tutorial' : run} tutorial={tutorial}
            onTutorialDone={() => update({ tutorialDone: true })} onRetry={() => setRun(n => n + 1)}
        />
    )
}

const Round = ({ tutorial, onTutorialDone, onRetry }) => {
    const navigate = useNavigate()
    const { character, settings, update, t } = useGame()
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
    const stampsRef = useRef(null)
    const nextStampRef = useRef(0)
    const retryRef = useRef(null)

    const isOver = phase === 'won' || phase === 'lost'
    const stats = useGameStats()

    const updateZombies = (next) => {
        zombiesRef.current = next
        setZombies(next)
    }

    const selectTarget = useCallback((id) => {
        targetRef.current = id
        setTargetId(id)
        stage.setTarget(id)
    }, [stage])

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
            audio.play('wave')
        }
    }
    const roadClearRef = useRef(roadClear)
    useEffect(() => { roadClearRef.current = roadClear })

    useEffect(() => {
        audio.setInGame(phase === 'playing')
        return () => audio.setInGame(false)
    }, [phase])

    useEffect(() => stage.setDamage(health <= 33 ? 2 : health <= 66 ? 1 : 0), [stage, health])

    // The last key presses of a lost round must not press a button, so the focus
    // moves to it a moment later.
    useEffect(() => {
        if (!isOver) return
        const id = setTimeout(() => retryRef.current?.focus(), 700)
        return () => clearTimeout(id)
    }, [isOver])

    // The game loop, run by the 3D scene once per frame. A layout effect, because it must
    // stop in the same moment the words leave the page: a frame can fall in between.
    useLayoutEffect(() => {
        stage.setFrozen(phase === 'paused')
        stage.setMood(phase === 'won' || phase === 'lost' ? phase : 'idle')
        if (phase !== 'playing') return

        const placeLabels = () => {
            const spots = []
            const nearestFirst = [...zombiesRef.current].sort((a, b) => b.x - a.x)
            for (const z of nearestFirst) {
                const at = isVisible(z) && stage.labelPoint(z.id)
                // width from the letter count: measuring the DOM every frame is slow
                const size = z.id === targetRef.current ? 1.15 : 1
                if (at) spots.push({ id: z.id, x: at.x, y: at.y, head: at.y, w: (z.text.length * 11.5 + 38) * size, near: z.x > DANGER_X })
            }
            const placed = new Map(stackLabels(spots, LABEL_HEIGHT, window.innerWidth).map(s => [s.id, s]))
            for (const el of labelsRef.current.children) {
                const spot = placed.get(Number(el.dataset.id))
                el.style.visibility = spot ? 'visible' : 'hidden'
                if (!spot) continue
                // whole pixels: sharper letters, and a far word that has not moved costs nothing
                const place = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px) translate(-50%, -100%)`
                if (el.place !== place) { el.place = place; el.style.transform = place }
                el.classList.toggle('danger', spot.near)
                // a string back to the zombie when the tag had to move up
                const lead = Math.round((spot.head - spot.y) / 8) * 8 // in steps: each change costs a layout
                if (el.lead !== lead) { el.lead = lead; el.style.setProperty('--lead', `${lead}px`) }
            }
        }

        const warned = new Set()
        let quietUntil = 0
        let moanAt = performance.now() + 2500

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
                audio.play('hurt', panOf(escaped[0]))
                hurtRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500 })
            }
            stage.sync(alive)
            placeLabels()
            const now = performance.now()
            const close = alive.find(z => z.x > DANGER_X && !warned.has(z.id))
            if (close) {
                warned.add(close.id)
                if (now > quietUntil) { audio.play('danger', panOf(close)); quietUntil = now + 1500 }
            }
            if (now > moanAt && alive.length > 0) {
                audio.play('growl', panOf(alive[0]))
                moanAt = now + 5000 + Math.random() * 5000
            }

            if (healthRef.current <= 0) {
                audio.play('lost')
                setPhase('lost')
            } else if (alive.length === 0) {
                roadClearRef.current()
            }
        })
        return () => stage.setTick(null)
    }, [stage, phase, waves, count, difficulty, selectTarget])

    const { stopClock } = stats
    // leaving the window pauses instead of letting the horde walk in
    useEffect(() => {
        const pause = () => { stopClock(); setPhase(p => (p === 'playing' ? 'paused' : p)) }
        window.addEventListener('blur', pause)
        return () => window.removeEventListener('blur', pause)
    }, [stopClock])

    const letterLog = (letter) => (lettersRef.current[letter] ??= { hits: 0, misses: 0, time: 0, timed: 0 })

    // the postmark left where a zombie stood
    const stampKill = (id) => {
        const at = stage.labelPoint(id)
        const el = stampsRef.current.children[nextStampRef.current]
        nextStampRef.current = (nextStampRef.current + 1) % STAMPS
        if (!at) return
        el.style.left = `${at.x}px`
        el.style.top = `${at.y + 26}px`
        el.animate(reducedMotion.matches
            ? [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }]
            : [{ opacity: 0, scale: 1.7 }, { opacity: 1, scale: 1, offset: 0.16 }, { opacity: 1, scale: 1, offset: 0.6 }, { opacity: 0, scale: 1 }], { duration: 620 })
    }

    // from: the zombie that was locked until this letter showed another one was meant
    const fireAt = (target, from) => {
        const log = letterLog(target.text[target.progress])
        const now = performance.now()
        log.hits++
        // pace is measured inside a word only; finding the next zombie is not typing
        if (target.progress > 0 && lastHitRef.current) {
            log.time += now - lastHitRef.current
            log.timed++
        }
        lastHitRef.current = now
        const progress = target.progress + 1
        const killed = progress === target.text.length
        if (killed) stampKill(target.id)
        stage.fire(target.id, killed)
        audio.play(character.fireEffect)
        stats.press(true, killed)
        if ((stats.streak + 1) % COMBO === 0) audio.play('combo')
        updateCharge(chargeRef.current + 1)

        updateZombies(zombiesRef.current
            .filter(z => !killed || z.id !== target.id)
            .map(z => (z.id === target.id ? { ...z, progress } : z.id === from?.id ? { ...z, progress: 0 } : z)))
        selectTarget(killed ? null : target.id)
        if (killed) audio.play('kill', panOf(target))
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
            if (!e.repeat) { stats.stopClock(); setPhase(phase === 'paused' ? 'playing' : 'paused') }
            return
        }
        if (phase !== 'playing' || e.target.closest?.('.lesson')) return
        if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) releaseBlast(); return }
        if (e.key === 'Backspace') { selectTarget(null); return }

        const letter = letterFromKey(e)
        if (!letter) return
        // keeps space from pressing a HUD button, and the winning letter out of the name field
        e.preventDefault()

        const { target, from } = resolveLetter(zombiesRef.current, targetRef.current, letter)
        if (target) { fireAt(target, from); return }

        audio.play('wrong')
        stats.press(false, false)
        const locked = zombiesRef.current.find(z => z.id === targetRef.current)
        if (!locked) return
        letterLog(locked.text[locked.progress]).misses++
        lastHitRef.current = null
        const tag = document.querySelector(`[data-id="${locked.id}"] .tag`)
        tag?.animate([{ backgroundColor: '#b5341f' }, { backgroundColor: '#b5341f' }], { duration: 160 })
        if (!reducedMotion.matches) tag?.animate([0, 5, -4, 2, 0].map(x => ({ translate: `${x}px 0` })), { duration: 160 })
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
    const { score, wpm, accuracy } = summarize({ chars: stats.correctChars, mistakes: stats.mistakes, seconds: stats.elapsed, difficulty })

    return (
        <main className="screen play">
            <h1 className="sr-only">Dead Letters</h1>
            <div ref={labelsRef} className="labels" dir="ltr">
                {!isOver && zombies.map(z => (
                    <Tag key={z.id} id={z.id} type={z.type} text={z.text} progress={z.progress} targeted={z.id === targetId} />
                ))}
            </div>
            <div ref={stampsRef} className="stamps" aria-hidden="true">
                {Array.from({ length: STAMPS }, (_, i) => <span key={i}>{t('returned')}</span>)}
            </div>

            <div ref={hurtRef} className="hurt" />

            <div className="hud" inert={phase !== 'playing'}>
                <div className="row">
                    <button className="btn icon" aria-label={t('sound')} aria-pressed={!muted} onClick={() => update({ muted: !muted })}>
                        <Icon name={muted ? 'muted' : 'sound'} />
                    </button>
                    <button className="btn icon" aria-label={t('pauseGame')} onClick={() => { stopClock(); setPhase('paused') }}><Icon name="pause" /></button>
                </div>
                {!tutorial && <dl className="readout">
                    <Stat label={t('points')} value={score} />
                    {waves && <Stat label={t('wave')} value={level} />}
                    <Stat label={t('left')} value={zombies.length} />
                    <Stat label={t('wpm')} value={wpm} />
                    <Stat label={t('accuracy')} value={`${accuracy}%`} />
                </dl>}
            </div>

            <div className="dash" inert={phase !== 'playing'}>
                <Meter label={t('barricade')} value={health} max={100} className={health <= 30 ? 'health low' : 'health'} text={health} />
                {stats.streak >= 10 && <div key={Math.floor(stats.streak / COMBO)} className="streak">×{stats.streak}</div>}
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
                        <Options />
                        <button className="btn" onClick={() => navigate('/gameSettings')}>{t('leaveGame')}</button>
                    </section>
                </div>
            )}

            {isOver && (
                <div className="veil result" role="dialog" aria-modal="true" aria-label={phase === 'won' ? t('youWon') : t('gameOver')}>
                    <section className="panel">
                        <h2>{phase === 'won' ? t('youWon') : t('gameOver')}</h2>
                        <span className={`postmark ${phase}`} aria-hidden="true">{t(phase === 'won' ? 'delivered' : 'returned')}</span>
                        <dl className="readout">
                            <Stat label={t('points')} value={score} />
                            {waves && <Stat label={t('wave')} value={level} />}
                            <Stat label={t('wpm')} value={wpm} />
                            <Stat label={t('accuracy')} value={`${accuracy}%`} />
                            <Stat label={t('kills')} value={waves ? stats.kills : `${stats.kills}/${count}`} />
                            <Stat label={t('bestStreak')} value={stats.bestStreak} />
                            <Stat label={t('mistakes')} value={stats.mistakes} />
                            <Stat label={t('time')} value={`${Math.floor(stats.elapsed)}s`} />
                        </dl>
                        {stats.correctChars > 0 && <Lesson letters={lettersRef} accuracy={accuracy} t={t} />}
                        <form onSubmit={handleSaveScore}>
                            <label htmlFor="player-name">{t('name')}</label>
                            <div className="row">
                                <input id="player-name" ref={nameRef} type="text" defaultValue={settings.name} maxLength={22} autoComplete="off" spellCheck="false" />
                                <button type="submit" className="btn" disabled={sending || stats.correctChars === 0}>{t(sending ? 'sending' : 'saveScore')}</button>
                            </div>
                            <label className="check">
                                <input type="checkbox" checked={settings.online} onChange={e => update({ online: e.target.checked })} />
                                <span>{t('postOnline')}</span>
                            </label>
                        </form>
                        <div className="row">
                            <button ref={retryRef} className="btn primary big" onClick={onRetry}>{t('retry')}</button>
                            <button className="btn" onClick={() => navigate('/gameSettings')}>{t('changeSetup')}</button>
                        </div>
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

// Position and the danger mark are written straight to the element every frame, so a
// letter re-renders only the one word it belongs to.
const Tag = memo(({ id, type, text, progress, targeted }) => (
    <div data-id={id} className="label" style={{ visibility: 'hidden', zIndex: targeted ? 2 : 1 }}>
        <span className={`tag ${type} ${targeted ? 'targeted' : ''}`}>
            <s>{text.slice(0, progress)}</s>{targeted ? <u>{text[progress]}</u> : text[progress]}{text.slice(progress + 1)}
        </span>
    </div>
))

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
