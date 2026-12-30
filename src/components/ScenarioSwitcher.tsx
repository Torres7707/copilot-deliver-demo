import type { components } from '../api/generated/api';
import { DEMO_SCENARIOS } from '../mocks/data';

export type DemoScenario = components['schemas']['DemoScenario'];

interface ScenarioSwitcherProps {
  scenario: DemoScenario;
  onChange: (scenario: DemoScenario) => void;
}

/**
 * The demo scenario is part of the URL, so a link (or a screenshot URL) fully
 * determines what the console renders.
 */
export function ScenarioSwitcher({ scenario, onChange }: ScenarioSwitcherProps) {
  return (
    <div className="scenario">
      <div className="field field--inline">
        <label className="field__label" htmlFor="demo-scenario">
          Demo scenario
        </label>
        <select
          id="demo-scenario"
          name="scenario"
          className="field__control"
          value={scenario}
          onChange={(event) => onChange(event.target.value as DemoScenario)}
        >
          {DEMO_SCENARIOS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>

      <div className="scenario__presets" role="group" aria-label="Scenario presets">
        {DEMO_SCENARIOS.map((option) => (
          <button
            key={option}
            type="button"
            className="preset"
            aria-pressed={scenario === option}
            aria-label={`Show ${option} scenario`}
            onClick={() => onChange(option)}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}
