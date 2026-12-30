import { useCallback, useState } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { createStage } from './stage/stage'
import { StageContext } from './stage/useStage'
import { useGame } from './context/GameSettingsContext'
import Characters from './pages/Characters'
import Play from './pages/Play'
import GameSettings from './pages/GameSettings'
import Leaderboard from './pages/Leaderboard'
import './App.css'

let sharedStage = null // one WebGL context for the life of the page

function App() {
    const { t } = useGame()
    const [stage, setStage] = useState(null)
    const [failed, setFailed] = useState(false)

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

    return (
        <>
            <canvas ref={mountCanvas} className="stage-canvas" aria-hidden="true" />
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
