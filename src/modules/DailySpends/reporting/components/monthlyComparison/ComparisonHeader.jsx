import PropTypes from 'prop-types';
import Select from 'react-select';
import { ArrowLeftRight } from 'react-bootstrap-icons';
import styles from '../../MonthlyComparison.module.scss';
import { monthOptionPropType } from './propTypes';

const ROLLING_AVERAGE = 'rolling-average';

const selectStyles = {
  control: (base, state) => ({
    ...base,
    minHeight: '2.7rem',
    borderColor: state.isFocused ? '#818cf8' : '#e2e8f0',
    borderRadius: '0.8rem',
    boxShadow: 'none',
    '&:hover': { borderColor: '#818cf8' },
  }),
  valueContainer: (base) => ({ ...base, padding: '0 0.7rem' }),
  menu: (base) => ({ ...base, zIndex: 30, marginTop: '0.3rem' }),
  menuList: (base) => ({ ...base, maxHeight: '240px', overflowY: 'auto' }),
  option: (base, state) => ({
    ...base,
    padding: '0.6rem 0.8rem',
    color: state.isSelected ? '#fff' : '#334155',
    backgroundColor: state.isSelected ? '#4f46e5' : state.isFocused ? '#eef2ff' : '#fff',
  }),
};

function ComparisonHeader({
  firstPeriod,
  secondPeriod,
  monthOptions,
  onFirstPeriodChange,
  onSecondPeriodChange,
  onSwapPeriods,
  isRollingAverage,
  paceMode,
  onPaceModeChange,
  dayCutoff,
  onBack,
  onShare,
}) {
  const rollingAverageOption = { value: ROLLING_AVERAGE, label: '3-Mo Rolling Avg' };
  const firstOptions = [
    rollingAverageOption,
    ...monthOptions.filter(({ value }) => value !== secondPeriod),
  ];
  const secondOptions = monthOptions.filter(
    ({ value }) => firstPeriod === ROLLING_AVERAGE || value !== firstPeriod
  );
  const selectedFirst =
    firstOptions.find(({ value }) => value === firstPeriod) || monthOptions[0] || null;
  const selectedSecond =
    secondOptions.find(({ value }) => value === secondPeriod) || monthOptions[0] || null;
  const firstPeriodLabel = selectedFirst?.label || 'Select period';
  const secondPeriodLabel = selectedSecond?.label || 'Select period';

  return (
    <header className={styles.comparisonHeader}>
      <div className={styles.periodPicker}>
        <div className={styles.periodField}>
          <label htmlFor="comparison-baseline">{firstPeriodLabel}</label>
          <Select
            inputId="comparison-baseline"
            options={firstOptions}
            value={selectedFirst}
            onChange={(option) => option && onFirstPeriodChange(option.value)}
            styles={selectStyles}
            isSearchable
            menuPlacement="auto"
          />
        </div>
        <button
          type="button"
          className={styles.swapButton}
          onClick={onSwapPeriods}
          disabled={isRollingAverage}
          aria-label="Swap comparison months"
          title={isRollingAverage ? 'Select two months to swap them' : 'Swap comparison months'}
        >
          <ArrowLeftRight size={17} />
        </button>
        <div className={styles.periodField}>
          <label htmlFor="comparison-current">{secondPeriodLabel}</label>
          <Select
            inputId="comparison-current"
            options={secondOptions}
            value={selectedSecond}
            onChange={(option) => option && onSecondPeriodChange(option.value)}
            styles={selectStyles}
            isSearchable
            menuPlacement="auto"
          />
        </div>
      </div>

      <div className={styles.controlPanel}>
        <div className={styles.controlRow}>
          <div className={styles.controlLabel}>
            <span>Month view</span>
            <small>
              {paceMode === 'same-day'
                ? `Through day ${dayCutoff}`
                : 'Include all dates in each month'}
            </small>
          </div>
          <div className={styles.segmentedControl} role="group" aria-label="Month comparison pace">
            <button
              type="button"
              className={paceMode === 'full' ? styles.segmentActive : ''}
              onClick={() => onPaceModeChange('full')}
            >
              Full month
            </button>
            <button
              type="button"
              className={paceMode === 'same-day' ? styles.segmentActive : ''}
              onClick={() => onPaceModeChange('same-day')}
            >
              Same-day pace
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

ComparisonHeader.propTypes = {
  firstPeriod: PropTypes.oneOfType([PropTypes.number, PropTypes.oneOf([ROLLING_AVERAGE])]).isRequired,
  secondPeriod: PropTypes.number.isRequired,
  monthOptions: PropTypes.arrayOf(monthOptionPropType).isRequired,
  onFirstPeriodChange: PropTypes.func.isRequired,
  onSecondPeriodChange: PropTypes.func.isRequired,
  onSwapPeriods: PropTypes.func.isRequired,
  isRollingAverage: PropTypes.bool.isRequired,
  paceMode: PropTypes.oneOf(['full', 'same-day']).isRequired,
  onPaceModeChange: PropTypes.func.isRequired,
  dayCutoff: PropTypes.number.isRequired,
  onBack: PropTypes.func.isRequired,
  onShare: PropTypes.func.isRequired,
};

export { ROLLING_AVERAGE };
export default ComparisonHeader;
