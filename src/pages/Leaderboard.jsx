import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Choice } from '../components/Controls'
import { useGame } from '../context/GameSettingsContext'
import { useStage } from '../stage/useStage'
import { isRtl } from '../translations'
import { getScores, clearScores, getOnlineScores } from '../leaderboard'

const DIFFICULTY_KEYS = { 1: 'easy', 2: 'medium', 3: 'hard' }

const Leaderboard = () => {
    const navigate = useNavigate()
    const { state } = useLocation()
    const { settings, language, t } = useGame()
    useStage('scores')
    const [board, setBoard] = useState(state?.latestId && !state.onlineId ? 'device' : 'online')
    const [mode, setMode] = useState(state?.mode ?? settings.mode)
    const [local, setLocal] = useState(getScores)
    const [online, setOnline] = useState({}) // mode -> rows, or 'failed'

    useEffect(() => {
        let current = true
        getOnlineScores(mode).catch(() => 'failed').then(rows => current && setOnline(all => ({ ...all, [mode]: rows })))
        return () => { current = false }
    }, [mode])

    const scores = board === 'device' ? local.filter(s => s.mode === mode) : online[mode]
    const latestId = board === 'device' ? state?.latestId : state?.onlineId
    const columns = ['rank', 'name', 'points', 'wpm', 'accuracy', 'kills', mode === 'waves' ? 'wave' : 'result', 'difficulty', 'date']

    return (
        <main className="screen scores" dir={isRtl(language) ? 'rtl' : 'ltr'}>
            <section className="panel wide">
                <div className="row spread">
                    <h1>{t('leaderboard')}</h1>
                    <Choice hideLegend legend={t('leaderboard')} name="board" value={board} onChange={setBoard}
                        options={[[t('online'), 'online'], [t('thisDevice'), 'device']]} />
                    <Choice hideLegend legend={t('mode')} name="mode" value={mode} onChange={setMode}
                        options={[[t('round'), 'round'], [t('waves'), 'waves']]} />
                </div>
                {state?.onlineFailed && <p className="note" role="status">{t('postFailed')}</p>}
                {!scores ? <p className="empty" role="status">{t('loading')}</p>
                    : scores === 'failed' ? <p className="empty" role="status">{t('onlineOffline')}</p>
                    : scores.length === 0 ? <p className="empty">{t('noScores')}</p> : (
                    <div className="table-scroll" tabIndex={0} role="region" aria-label={t('leaderboard')}>
                        <table>
                            <thead><tr>{columns.map(key => <th key={key}>{t(key)}</th>)}</tr></thead>
                            <tbody>
                                {scores.map((s, i) => (
                                    <tr key={s.id} className={s.id === latestId ? 'latest' : ''}>
                                        <td><span className={`rank ${i < 3 ? 'top' : ''}`}>{i + 1}</span></td>
                                        <td className="who" dir="auto">{s.name}</td>
                                        <td className="points">{s.score}</td>
                                        <td>{s.wpm}</td>
                                        <td>{s.accuracy}%</td>
                                        <td>{s.kills}</td>
                                        {mode === 'waves' ? <td>{s.wave}</td>
                                            : <td className={s.result === 'won' ? 'won' : 'lost'}>{t(s.result === 'won' ? 'won' : 'lost')}</td>}
                                        <td>{t(DIFFICULTY_KEYS[s.difficulty] ?? 'easy')}</td>
                                        <td>{new Date(s.date).toLocaleDateString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <div className="row">
                    <button className="btn" onClick={() => navigate('/')}>{t('home')}</button>
                    {board === 'device' && local.length > 0 && <button className="btn" onClick={() => { clearScores(); setLocal([]) }}>{t('clear')}</button>}
                    <button className="btn primary" onClick={() => navigate('/gameSettings')}>{t('playAgain')}</button>
                </div>
            </section>
        </main>
    )
}

export default Leaderboard
