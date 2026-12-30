import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useGame } from '../context/GameSettingsContext'
import { useStage } from '../stage/useStage'
import { isRtl } from '../translations'
import { getScores, clearScores } from '../leaderboard'

const DIFFICULTY_KEYS = { 1: 'easy', 2: 'medium', 3: 'hard' }
const COLUMNS = ['rank', 'name', 'wpm', 'accuracy', 'kills', 'mistakes', 'difficulty', 'result', 'date']

const Leaderboard = () => {
    const navigate = useNavigate()
    const location = useLocation()
    const { language, t } = useGame()
    useStage('scores')
    const latestId = location.state?.latestId
    const [scores, setScores] = useState(() => getScores())

    const handleClear = () => {
        clearScores()
        setScores([])
    }

    return (
        <main className="screen scores" dir={isRtl(language) ? 'rtl' : 'ltr'}>
            <section className="panel wide">
                <h1>{t('leaderboard')}</h1>
                {scores.length === 0 ? <p className="empty">{t('noScores')}</p> : (
                    <div className="table-scroll" tabIndex={0} role="region" aria-label={t('leaderboard')}>
                        <table>
                            <thead><tr>{COLUMNS.map(key => <th key={key}>{t(key)}</th>)}</tr></thead>
                            <tbody>
                                {scores.map((s, i) => (
                                    <tr key={s.id} className={s.id === latestId ? 'latest' : ''}>
                                        <td><span className={`rank ${i < 3 ? 'top' : ''}`}>{i + 1}</span></td>
                                        <td className="who" dir="auto">{s.name}</td>
                                        <td className="wpm">{s.wpm}</td>
                                        <td>{s.accuracy}%</td>
                                        <td>{s.kills}</td>
                                        <td>{s.mistakes}</td>
                                        <td>{t(DIFFICULTY_KEYS[s.difficulty] ?? 'easy')}</td>
                                        <td className={s.result === 'won' ? 'won' : 'lost'}>{t(s.result === 'won' ? 'won' : 'lost')}</td>
                                        <td>{new Date(s.date).toLocaleDateString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <div className="row">
                    <button className="btn" onClick={() => navigate('/')}>{t('home')}</button>
                    {scores.length > 0 && <button className="btn" onClick={handleClear}>{t('clear')}</button>}
                    <button className="btn primary" onClick={() => navigate('/gameSettings')}>{t('playAgain')}</button>
                </div>
            </section>
        </main>
    )
}

export default Leaderboard
