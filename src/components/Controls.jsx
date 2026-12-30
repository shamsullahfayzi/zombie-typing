// Form controls shared by the setup and leaderboard screens.
export const Choice = ({ legend, name, options, value, onChange, hint, hideLegend }) => (
    <fieldset className="choice">
        <legend className={hideLegend ? 'sr-only' : ''}>{legend}</legend>
        <div className="segments">
            {options.map(([label, option]) => (
                <label key={String(option)}>
                    <input type="radio" name={name} checked={option === value} onChange={() => onChange(option)} />
                    <span>{label}</span>
                </label>
            ))}
        </div>
        {hint && <p>{hint}</p>}
    </fieldset>
)

export const Slider = ({ label, value, min, max, step = 1, onChange, suffix = '' }) => (
    <label className="slider">
        <span>{label}</span>
        <output dir="ltr">{value}{suffix}</output>
        <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} />
    </label>
)
