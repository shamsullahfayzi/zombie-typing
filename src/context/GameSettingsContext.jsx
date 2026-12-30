import { createContext, useContext, useEffect, useState } from "react";
import { CHARACTERS } from '../characters'
import { text } from '../text'
import * as audio from '../audio'
const GameSettingsContext = createContext();

export function GameSettingsProvider({children}) {
    const [character,setCharacter] = useState(CHARACTERS[0])
    const [difficulity, setDifficulty] = useState(1)
    const [zombiesCount,setZombieCount] = useState(10)
    const [map,setMap] = useState('maple')
    const [graphics,setGraphics] = useState('auto')
    const [backgroundMusic,setBackgroundMusic] = useState(true)
    useEffect(() => audio.installUnlockHandlers(), [])
    useEffect(() => {
        audio.setMusicMuted(!backgroundMusic)
    }, [backgroundMusic])
      const toggleBackground = () => { setBackgroundMusic(prev => !prev); };
    const t = (key) => text[key];
    return (
        <GameSettingsContext.Provider value={{character,setCharacter,
            difficulity,setDifficulty,zombiesCount,setZombieCount
            ,map,setMap,graphics,setGraphics,backgroundMusic,toggleBackground,t
        }}
            >
                {children}
            </GameSettingsContext.Provider>
        
    )   
}
export function useGame() {return useContext(GameSettingsContext)}