import PropTypes from 'prop-types';
import Select from 'react-select';
import styles from '../../styles/YearlyReport.module.scss';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const selectStyles = {
  control: (base) => ({
    ...base,
    minHeight: '2.25rem',
    borderColor: '#cbd5e1',
    borderRadius: '0.65rem',
    boxShadow: 'none',
    '&:hover': { borderColor: '#4f46e5' },
  }),
  valueContainer: (base) => ({ ...base, padding: '0 0.55rem' }),
  indicatorsContainer: (base) => ({ ...base, minHeight: '2.25rem' }),
  menu: (base) => ({ ...base, zIndex: 30, marginTop: '0.25rem' }),
  menuList: (base) => ({ ...base, maxHeight: '240px', overflowY: 'auto' }),
  option: (base, state) => ({
    ...base,
    padding: '0.55rem 0.75rem',
    color: state.isSelected ? '#fff' : '#334155',
    backgroundColor: state.isSelected ? '#4f46e5' : state.isFocused ? '#eef2ff' : '#fff',
    ':active': { backgroundColor: '#e0e7ff' },
  }),
};

function ReportRangeSelector({
  years,
  startYear,
  startMonth,
  endYear,
  endMonth,
  onStartYearChange,
  onStartMonthChange,
  onEndYearChange,
  onEndMonthChange,
}) {
  const startPeriod = startYear * 12 + startMonth;
  const endPeriod = endYear * 12 + endMonth;
  const periods = years.flatMap((year) => MONTHS.map((name, month) => ({
    value: year * 12 + month,
    label: `${name} ${year}`,
  }))).sort((a, b) => b.value - a.value);
  const startPeriodOptions = periods.filter(({ value }) => value <= endPeriod);
  const endPeriodOptions = periods.filter(({ value }) => value >= startPeriod);

  return (
    <section className={styles.rangeSelector} aria-label="Choose report date range">
      <div className={styles.rangeGroup}>
        <label htmlFor="report-start-period">From</label>
        <Select
          inputId="report-start-period"
          aria-label="Start month and year"
          className={styles.rangeSelect}
          styles={selectStyles}
          options={startPeriodOptions}
          value={startPeriodOptions.find(({ value }) => value === startPeriod)}
          onChange={(selected) => {
            const period = selected.value;
            onStartYearChange(Math.floor(period / 12));
            onStartMonthChange(period % 12);
          }}
          isSearchable={false}
          maxMenuHeight={240}
          menuPlacement="auto"
        />
      </div>
      <div className={styles.rangeGroup}>
        <label htmlFor="report-end-period">To</label>
        <Select
          inputId="report-end-period"
          aria-label="End month and year"
          className={styles.rangeSelect}
          styles={selectStyles}
          options={endPeriodOptions}
          value={endPeriodOptions.find(({ value }) => value === endPeriod)}
          onChange={(selected) => {
            const period = selected.value;
            onEndYearChange(Math.floor(period / 12));
            onEndMonthChange(period % 12);
          }}
          isSearchable={false}
          maxMenuHeight={240}
          menuPlacement="auto"
        />
      </div>
    </section>
  );
}

ReportRangeSelector.propTypes = {
  years: PropTypes.arrayOf(PropTypes.number).isRequired,
  startYear: PropTypes.number.isRequired,
  startMonth: PropTypes.number.isRequired,
  endYear: PropTypes.number.isRequired,
  endMonth: PropTypes.number.isRequired,
  onStartYearChange: PropTypes.func.isRequired,
  onStartMonthChange: PropTypes.func.isRequired,
  onEndYearChange: PropTypes.func.isRequired,
  onEndMonthChange: PropTypes.func.isRequired,
};

export default ReportRangeSelector;
