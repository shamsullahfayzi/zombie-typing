import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { CHARACTERS } from '../characters'
import { text } from '../text'
import { loadSettings, saveSettings } from '../settings'
import * as audio from '../audio'

const GameSettingsContext = createContext()

export function GameSettingsProvider({ children }) {
    const [settings, setSettings] = useState(loadSettings)
    const { hero, muted, music, effects } = settings

    useEffect(() => audio.installUnlockHandlers(), [])
    useEffect(() => saveSettings(settings), [settings])
    useEffect(() => audio.setMusicMuted(muted), [muted])
    useEffect(() => audio.setVolume(music, effects), [music, effects])

    const value = useMemo(() => ({
        settings,
        update: (patch) => setSettings(s => ({ ...s, ...patch })),
        character: CHARACTERS.find(c => c.name === hero),
        t: (key) => text[key],
    }), [settings, hero])

    return <GameSettingsContext.Provider value={value}>{children}</GameSettingsContext.Provider>
}

export function useGame() { return useContext(GameSettingsContext) }
