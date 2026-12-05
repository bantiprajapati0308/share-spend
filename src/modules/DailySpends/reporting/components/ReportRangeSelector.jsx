import PropTypes from 'prop-types';
import { Form } from 'react-bootstrap';
import styles from '../../styles/YearlyReport.module.scss';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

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
  const startYearOptions = years.filter((year) => (
    year < endYear || (year === endYear && startMonth <= endMonth)
  ));
  const endYearOptions = years.filter((year) => (
    year > startYear || (year === startYear && endMonth >= startMonth)
  ));
  const startMonthOptions = MONTHS.map((name, month) => ({ name, month }))
    .filter(({ month }) => startYear < endYear || month <= endMonth);
  const endMonthOptions = MONTHS.map((name, month) => ({ name, month }))
    .filter(({ month }) => startYear < endYear || month >= startMonth);

  return (
    <section className={styles.rangeSelector} aria-label="Choose report date range">
      <div className={styles.rangeGroup}>
        <label htmlFor="report-start-month">From</label>
        <div className={styles.rangeInputs}>
          <Form.Select
            id="report-start-month"
            className={styles.rangeSelect}
            value={startMonth}
            onChange={(event) => onStartMonthChange(Number(event.target.value))}
            aria-label="Start month"
          >
            {startMonthOptions.map(({ name, month }) => (
              <option value={month} key={name}>{name}</option>
            ))}
          </Form.Select>
          <Form.Select
            className={styles.rangeSelect}
            value={startYear}
            onChange={(event) => onStartYearChange(Number(event.target.value))}
            aria-label="Start year"
          >
            {startYearOptions.map((year) => <option value={year} key={year}>{year}</option>)}
          </Form.Select>
        </div>
      </div>
      <span className={styles.rangeSeparator}>to</span>
      <div className={styles.rangeGroup}>
        <label htmlFor="report-end-month">To</label>
        <div className={styles.rangeInputs}>
          <Form.Select
            id="report-end-month"
            className={styles.rangeSelect}
            value={endMonth}
            onChange={(event) => onEndMonthChange(Number(event.target.value))}
            aria-label="End month"
          >
            {endMonthOptions.map(({ name, month }) => (
              <option value={month} key={name}>{name}</option>
            ))}
          </Form.Select>
          <Form.Select
            className={styles.rangeSelect}
            value={endYear}
            onChange={(event) => onEndYearChange(Number(event.target.value))}
            aria-label="End year"
          >
            {endYearOptions.map((year) => <option value={year} key={year}>{year}</option>)}
          </Form.Select>
        </div>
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
