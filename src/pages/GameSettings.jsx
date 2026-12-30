import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MAP_NAMES } from '../characters'
import { Choice, Slider } from '../components/Controls'
import { useGame } from '../context/GameSettingsContext'
import { useStage } from '../stage/useStage'
import { isRtl } from '../translations'
import { ALL_TYPES, COUNT_LIMITS, LENGTH_LIMITS } from '../settings'
import * as audio from '../audio'

const DIFFICULTIES = [['easy', 1], ['medium', 2], ['hard', 3]]
const LANGUAGES = [['English', 'en'], ['فارسی', 'fs'], ['پښتو', 'ps']]
const [SHORTEST, LONGEST] = LENGTH_LIMITS

const GameSettings = () => {
    const navigate = useNavigate()
    const { settings, update, character, language, t } = useGame()
    const { map, mode, difficulty, count, types, lengths, graphics, music, effects } = settings
    const [tab, setTab] = useState('game')
    useStage('map')

    const toggleType = (type) => {
        const next = types.includes(type) ? types.filter(x => x !== type) : [...types, type]
        if (next.length > 0) update({ types: next }) // an empty horde is no game
    }

    return (
        <main className="screen setup" dir={isRtl(language) ? 'rtl' : 'ltr'}>
            <section className="panel">
                <h1>{t('title')}</h1>
                <Choice hideLegend legend={t('title')} name="tab" value={tab} onChange={setTab}
                    options={['game', 'horde', 'options'].map(key => [t(`${key}Tab`), key])} />

                {tab === 'game' && <>
                    <Choice legend={t('map')} name="map" value={map} onChange={v => update({ map: v })}
                        options={MAP_NAMES.map(name => [t(name), name])} hint={t(`${map}Desc`)} />
                    <Choice legend={t('mode')} name="mode" value={mode} onChange={v => update({ mode: v })}
                        options={[[t('round'), 'round'], [t('waves'), 'waves']]} hint={t(`${mode}Desc`)} />
                    <Choice legend={t('difficulty')} name="difficulty" value={difficulty} onChange={v => update({ difficulty: v })}
                        options={DIFFICULTIES.map(([key, value]) => [t(key), value])} hint={t(`${DIFFICULTIES[difficulty - 1][0]}Desc`)} />
                </>}

                {tab === 'horde' && <>
                    {mode === 'round'
                        ? <Slider label={t('hordeSize')} value={count} min={COUNT_LIMITS[0]} max={COUNT_LIMITS[1]} onChange={v => update({ count: v })} />
                        : <p className="note">{t('wavesSize')}</p>}
                    <fieldset className="choice">
                        <legend>{t('zombieTypes')}</legend>
                        <div className="checks">
                            {ALL_TYPES.map(type => (
                                <label key={type}>
                                    <input type="checkbox" checked={types.includes(type)} onChange={() => toggleType(type)} />
                                    <span><strong>{t(type)}</strong> {t(`${type}Desc`)}</span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                    <Choice legend={t('wordLength')} name="lengths" value={lengths !== null} onChange={custom => update({ lengths: custom ? [3, 6] : null })}
                        options={[[t('byDifficulty'), false], [t('custom'), true]]} />
                    {lengths && <>
                        <Slider label={t('shortest')} value={lengths[0]} min={SHORTEST} max={LONGEST}
                            onChange={v => update({ lengths: [v, Math.max(v, lengths[1])] })} />
                        <Slider label={t('longest')} value={lengths[1]} min={SHORTEST} max={LONGEST}
                            onChange={v => update({ lengths: [Math.min(v, lengths[0]), v] })} />
                    </>}
                </>}

                {tab === 'options' && <>
                    <Slider label={t('music')} value={music} min={0} max={100} step={5} suffix="%" onChange={v => update({ music: v, muted: false })} />
                    <Slider label={t('effects')} value={effects} min={0} max={100} step={5} suffix="%"
                        onChange={v => { update({ effects: v }); audio.play(character.fireEffect) }} />
                    <Choice legend={t('language')} name="language" value={language} onChange={v => update({ language: v })} options={LANGUAGES} />
                    <Choice legend={t('graphics')} name="graphics" value={graphics} onChange={v => update({ graphics: v })}
                        options={['auto', 'high', 'low'].map(level => [t(level), level])} />
                    <button className="btn" onClick={() => { update({ tutorialDone: false }); navigate('/play') }}>{t('replayTutorial')}</button>
                </>}

                <div className="row">
                    <button className="btn" onClick={() => navigate('/')}>{t('back')}</button>
                    <button className="btn primary big" onClick={() => navigate('/play')}>{t('playGame')}</button>
                </div>
            </section>
        </main>
    )
}

export default GameSettings
