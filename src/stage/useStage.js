import { createContext, useContext, useEffect } from 'react'
import { useGame } from '../context/GameSettingsContext'

export const StageContext = createContext(null)

// Points the shared 3D scene at the current screen.
export function useStage(view, map) {
    const stage = useContext(StageContext)
    const { character, settings } = useGame()
    const { graphics } = settings
    const mapName = map ?? settings.map
    useEffect(() => {
        stage.setFrozen(false)
        stage.setMood('idle')
        stage.show(view, character.name, mapName)
    }, [stage, view, character.name, mapName])
    useEffect(() => stage.setQuality(graphics), [stage, graphics])
    return stage
}
