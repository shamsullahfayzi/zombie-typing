import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { CHARACTERS } from '../characters'
import { translations } from '../translations'
import { loadSettings, saveSettings } from '../settings'
import * as audio from '../audio'

const GameSettingsContext = createContext()

export function GameSettingsProvider({ children }) {
    const [settings, setSettings] = useState(loadSettings)
    const { hero, language, muted, music, effects } = settings

    useEffect(() => audio.installUnlockHandlers(), [])
    useEffect(() => saveSettings(settings), [settings])
    useEffect(() => audio.setMusicMuted(muted), [muted])
    useEffect(() => audio.setVolume(music, effects), [music, effects])

    const value = useMemo(() => ({
        settings,
        update: (patch) => setSettings(s => ({ ...s, ...patch })),
        character: CHARACTERS.find(c => c.name === hero),
        language,
        t: (key) => translations[language][key] ?? translations.en[key],
    }), [settings, hero, language])

    return <GameSettingsContext.Provider value={value}>{children}</GameSettingsContext.Provider>
}

export function useGame() { return useContext(GameSettingsContext) }
