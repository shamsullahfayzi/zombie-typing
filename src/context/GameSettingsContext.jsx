import { createContext, useContext, useEffect, useState } from "react";
import { CHARACTERS } from '../characters'
import { translations } from '../translations'
import * as audio from '../audio'
const GameSettingsContext = createContext();

export function GameSettingsProvider({children}) {
    const [character,setCharacter] = useState(CHARACTERS[0])
    const [difficulity, setDifficulty] = useState(1)
    const [zombiesCount,setZombieCount] = useState(10)
    const [map,setMap] = useState('maple')
    const [graphics,setGraphics] = useState('auto')
    const [language,setLanguage] = useState('en')
    const [backgroundMusic,setBackgroundMusic] = useState(true)
    useEffect(() => audio.installUnlockHandlers(), [])
    useEffect(() => {
        audio.setMusicMuted(!backgroundMusic)
    }, [backgroundMusic])
      const toggleBackground = () => { setBackgroundMusic(prev => !prev); };
    const t = (key) => (translations[language] ?? translations.en)[key] ?? translations.en[key];
    return (
        <GameSettingsContext.Provider value={{character,setCharacter,
            difficulity,setDifficulty,zombiesCount,setZombieCount
            ,map,setMap,graphics,setGraphics,language,setLanguage,backgroundMusic,toggleBackground,t
        }}
            >
                {children}
            </GameSettingsContext.Provider>
        
    )   
}
export function useGame() {return useContext(GameSettingsContext)}