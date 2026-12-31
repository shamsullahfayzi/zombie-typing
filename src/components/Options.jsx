import { Choice, Slider } from './Controls'
import { useGame } from '../context/GameSettingsContext'
import { PRESETS } from '../settings'
import * as audio from '../audio'

// Sound and graphics, on the setup screen and in the pause menu.
const Options = () => {
    const { settings: { graphics, music, effects, muted }, update, character, t } = useGame()
    return (
        <>
            <Choice legend={t('sound')} name="muted" value={muted} onChange={v => update({ muted: v })}
                options={[[t('soundOn'), false], [t('soundOff'), true]]} />
            <Slider label={t('music')} value={music} min={0} max={100} step={5} suffix="%" onChange={v => update({ music: v })} />
            <Slider label={t('effects')} value={effects} min={0} max={100} step={5} suffix="%"
                onChange={v => { update({ effects: v }); audio.play(character.fireEffect) }} />
            <Choice legend={t('graphics')} name="graphics" value={graphics} onChange={v => update({ graphics: v })}
                options={PRESETS.map(level => [t(level), level])} hint={t('graphicsDesc')} />
        </>
    )
}

export default Options
