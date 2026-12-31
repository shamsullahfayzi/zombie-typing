import { createContext, useContext, useEffect } from 'react'
import { useGame } from '../context/GameSettingsContext'

export const StageContext = createContext(null)

// Points the shared 3D scene at the current screen. Graphics are set once in App.jsx.
export function useStage(view, map) {
    const stage = useContext(StageContext)
    const { character, settings } = useGame()
    const mapName = map ?? settings.map
    useEffect(() => {
        stage.setFrozen(false)
        stage.setMood('idle')
        stage.setTarget(null)
        stage.show(view, character.name, mapName)
        stage.setDamage(0)
    }, [stage, view, character.name, mapName])
    return stage
}
