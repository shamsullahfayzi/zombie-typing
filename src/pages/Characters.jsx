import { useNavigate } from 'react-router-dom'
import { CHARACTERS } from '../characters'
import { useGame } from '../context/GameSettingsContext'
import { useStage } from '../stage/useStage'
import Icon from '../components/Icon'

const Characters = () => {
    const navigate = useNavigate()
    const { character, update, t } = useGame()
    useStage('heroes')

    return (
        <main className="screen heroes">
            <h1 className="sr-only">Dead Letters</h1>
            {/* always left-to-right: the buttons sit under the 3D figures */}
            <div className="hero-picker" role="radiogroup" aria-label={t('chooseHero')} dir="ltr">
                {CHARACTERS.map(hero => (
                    <label key={hero.name} className="hero-choice">
                        <input
                            type="radio" name="hero" checked={hero.name === character.name}
                            onChange={() => update({ hero: hero.name })}
                        />
                        <span className="nameplate">
                            <strong>{hero.label}</strong>
                            <span dir="auto">{t(hero.roleKey)}</span>
                        </span>
                    </label>
                ))}
            </div>
            <div className="row">
                <button className="btn" onClick={() => navigate('/leaderboard')}><Icon name="trophy" />{t('leaderboard')}</button>
                <button className="btn" onClick={() => navigate('/gameSettings')}>{t('setUp')}</button>
                <button autoFocus className="btn primary big" onClick={() => navigate('/play')}>{t('startShift')}</button>
            </div>
        </main>
    )
}

export default Characters
