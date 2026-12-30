import { useNavigate } from 'react-router-dom'
import { MAP_NAMES } from '../characters'
import { useGame } from '../context/GameSettingsContext'
import { useStage } from '../stage/useStage'
import { isRtl } from '../translations'

const DIFFICULTIES = [['easy', 1], ['medium', 2], ['hard', 3]]
const ZOMBIE_COUNTS = [5, 10, 15, 20]
const LANGUAGES = [['English', 'en'], ['فارسی', 'fs'], ['پښتو', 'ps']]

const Choice = ({ legend, name, options, value, onChange, hint }) => (
    <fieldset className="choice">
        <legend>{legend}</legend>
        <div className="segments">
            {options.map(([label, option]) => (
                <label key={option}>
                    <input type="radio" name={name} checked={option === value} onChange={() => onChange(option)} />
                    <span>{label}</span>
                </label>
            ))}
        </div>
        {hint && <p>{hint}</p>}
    </fieldset>
)

const GameSettings = () => {
    const navigate = useNavigate()
    const {
        difficulity, setDifficulty, zombiesCount, setZombieCount,
        language, setLanguage, map, setMap, graphics, setGraphics, t,
    } = useGame()
    useStage('map')

    return (
        <main className="screen setup" dir={isRtl(language) ? 'rtl' : 'ltr'}>
            <section className="panel">
                <h1>{t('title')}</h1>
                <Choice legend={t('map')} name="map" value={map} onChange={setMap}
                    options={MAP_NAMES.map(name => [t(name), name])} hint={t(`${map}Desc`)} />
                <Choice legend={t('difficulty')} name="difficulty" value={difficulity} onChange={setDifficulty}
                    options={DIFFICULTIES.map(([key, value]) => [t(key), value])} hint={t(`${DIFFICULTIES[difficulity - 1][0]}Desc`)} />
                <Choice legend={t('hordeSize')} name="count" value={zombiesCount} onChange={setZombieCount}
                    options={ZOMBIE_COUNTS.map(n => [n, n])} />
                <Choice legend={t('language')} name="language" value={language} onChange={setLanguage} options={LANGUAGES} />
                <Choice legend={t('graphics')} name="graphics" value={graphics} onChange={setGraphics}
                    options={['auto', 'high', 'low'].map(level => [t(level), level])} />
                <div className="row">
                    <button className="btn" onClick={() => navigate('/')}>{t('back')}</button>
                    <button className="btn primary big" onClick={() => navigate('/play')}>{t('playGame')}</button>
                </div>
            </section>
        </main>
    )
}

export default GameSettings
