import { useNavigate } from 'react-router-dom'
import { CHARACTERS } from '../characters'
import { useGame } from '../context/GameSettingsContext'
import { useStage } from '../stage/useStage'
import Icon from '../components/Icon'

const Characters = () => {
    const navigate = useNavigate()
    const { character, setCharacter, t } = useGame()
    useStage('heroes')

    return (
        <main className="screen heroes">
            <h1 className="sr-only">Zombie Typing</h1>
            <div className="hero-picker" role="radiogroup" aria-label={t('chooseHero')}>
                {CHARACTERS.map(hero => (
                    <label key={hero.name} className="hero-choice">
                        <input
                            type="radio" name="hero" checked={hero.name === character.name}
                            onChange={() => setCharacter(hero)}
                        />
                        <span className="nameplate">
                            <strong>{hero.label}</strong>
                            <span>{t(hero.roleKey)}</span>
                        </span>
                    </label>
                ))}
            </div>
            <div className="row">
                <button className="btn" onClick={() => navigate('/leaderboard')}><Icon name="trophy" />{t('leaderboard')}</button>
                <button className="btn primary big" onClick={() => navigate('/gameSettings')}>{t('next')}</button>
            </div>
        </main>
    )
}

export default Characters
