import PropTypes from 'prop-types';
import { ArrowDownRight, ArrowUpRight, CalendarWeek, Speedometer2 } from 'react-bootstrap-icons';
import { formatYearlyCurrency } from '../../yearlyReportUtils';
import styles from '../../MonthlyComparison.module.scss';
import { categoryChangePropType, monthlyMetricsPropType } from './propTypes';

const getDelta = (current, baseline) => current - baseline;

function KeyShiftHighlights({ baseline, current, baselineLabel, categoryChanges }) {
  const biggestIncrease = categoryChanges
    .filter((category) => category.type === 'spend' && category.change > 0)
    .sort((left, right) => right.change - left.change)[0];
  const biggestSaving = categoryChanges
    .filter((category) => category.type === 'spend' && category.change < 0)
    .sort((left, right) => left.change - right.change)[0];
  const dailyBurnChange = getDelta(current.dailyBurn, baseline.dailyBurn);

  return (
    <section className={styles.highlightsSection} aria-labelledby="key-shifts-heading">
      <div className={styles.sectionHeading}>
        <div>
          <span className={styles.sectionEyebrow}>WHAT MOVED</span>
          <h2 id="key-shifts-heading">Key shifts</h2>
        </div>
      </div>
      <div className={styles.highlightsGrid}>
        <article className={styles.highlightCard}>
          <span className={styles.highlightIcon}><ArrowUpRight size={17} /></span>
          <div>
            <small>Largest spend increase</small>
            <strong>{biggestIncrease ? biggestIncrease.name : 'No increases'}</strong>
            <span className={styles.increaseText}>
              {biggestIncrease ? `+${formatYearlyCurrency(biggestIncrease.change)}` : 'Spending stayed level or lower'}
            </span>
          </div>
        </article>
        <article className={styles.highlightCard}>
          <span className={`${styles.highlightIcon} ${styles.savingIcon}`}><ArrowDownRight size={17} /></span>
          <div>
            <small>Biggest saving</small>
            <strong>{biggestSaving ? biggestSaving.name : 'No decreases'}</strong>
            <span className={styles.savingText}>
              {biggestSaving ? `−${formatYearlyCurrency(Math.abs(biggestSaving.change))}` : 'Spending stayed level or higher'}
            </span>
          </div>
        </article>
        <article className={styles.highlightCard}>
          <span className={`${styles.highlightIcon} ${styles.neutralIcon}`}><Speedometer2 size={17} /></span>
          <div>
            <small>Daily spend pace</small>
            <strong>{formatYearlyCurrency(current.dailyBurn)} / day</strong>
            <span className={dailyBurnChange > 0 ? styles.increaseText : styles.savingText}>
              {dailyBurnChange > 0 ? '+' : dailyBurnChange < 0 ? '−' : ''}
              {formatYearlyCurrency(Math.abs(dailyBurnChange))} vs {baselineLabel}
            </span>
          </div>
        </article>
        <article className={styles.highlightCard}>
          <span className={`${styles.highlightIcon} ${styles.neutralIcon}`}><CalendarWeek size={17} /></span>
          <div>
            <small>Weekend share</small>
            <strong>{current.weekendShare.toFixed(0)}% of expenses</strong>
            <span className={styles.neutralText}>
              {baselineLabel} {baseline.weekendShare.toFixed(0)}%
            </span>
          </div>
        </article>
      </div>
    </section>
  );
}

KeyShiftHighlights.propTypes = {
  baseline: monthlyMetricsPropType.isRequired,
  current: monthlyMetricsPropType.isRequired,
  baselineLabel: PropTypes.string.isRequired,
  categoryChanges: PropTypes.arrayOf(categoryChangePropType).isRequired,
};

export default KeyShiftHighlights;
