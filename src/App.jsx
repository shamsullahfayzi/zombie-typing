import { useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { createStage } from './stage/stage'
import { StageContext } from './stage/useStage'
import { useGame } from './context/GameSettingsContext'
import Characters from './pages/Characters'
import Play from './pages/Play'
import GameSettings from './pages/GameSettings'
import Leaderboard from './pages/Leaderboard'
import { QUALITY } from './quality'
import * as audio from './audio'
import './App.css'

let sharedStage = null // one WebGL context for the life of the page

function App() {
    const { t, settings: { graphics } } = useGame()
    const [stage, setStage] = useState(null)
    const [failed, setFailed] = useState(false)
    const [reduced, setReduced] = useState(null) // preset the game fell back to

    const mountCanvas = useCallback((canvas) => {
        if (!canvas) return
        try {
            sharedStage ??= createStage(canvas)
            setStage(sharedStage)
        } catch (error) {
            console.error(error)
            setFailed(true)
        }
    }, [])

    useEffect(() => {
        if (!stage) return
        // the saved choice stays as it is; stepping down lasts until the next visit
        stage.setQuality(graphics, (preset) => {
            audio.setMaxVoices(QUALITY[preset].voices)
            if (preset !== graphics) setReduced(preset)
        })
        audio.setMaxVoices(QUALITY[graphics].voices)
    }, [stage, graphics])

    return (
        <>
            <canvas ref={mountCanvas} className="stage-canvas" aria-hidden="true" />
            {reduced && reduced !== graphics && <p key={reduced} className="notice" role="status">{t('reduced')} {t(reduced)}</p>}
            {failed && <p className="fatal" role="alert">{t('noWebgl')}</p>}
            {stage && (
                <StageContext value={stage}>
                    <BrowserRouter>
                        <Routes>
                            <Route path='/' element={<Characters />} />
                            <Route path="/gameSettings" element={<GameSettings />} />
                            <Route path='/play' element={<Play />} />
                            <Route path='/leaderboard' element={<Leaderboard />} />
                        </Routes>
                    </BrowserRouter>
                </StageContext>
            )}
        </>
    )
}

export default App
