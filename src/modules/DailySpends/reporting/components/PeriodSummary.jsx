import PropTypes from 'prop-types';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircleFill,
  ExclamationCircleFill,
  PiggyBankFill,
} from 'react-bootstrap-icons';
import styles from '../../styles/YearlyReport.module.scss';

function PeriodSummary({ report, periodLabel, previousPeriodLabel, expenseChange, formatCurrency, formatCompactCurrency }) {
  const savingsRate = report.incomeTotal > 0 ? (report.netSavings / report.incomeTotal) * 100 : 0;
  const ringRate = Math.max(0, Math.min(100, savingsRate));
  const ringCircumference = 2 * Math.PI * 40;
  const otherExpenseTotal = report.otherExpenseTotal || 0;
  const totalExpenses = report.expenseTotal || 0;
  const cashShare = totalExpenses > 0 ? (report.cashExpenseTotal / totalExpenses) * 100 : 0;
  const cardShare = totalExpenses > 0 ? (report.creditCardTotal / totalExpenses) * 100 : 0;
  const otherShare = totalExpenses > 0 ? (otherExpenseTotal / totalExpenses) * 100 : 0;

  return (
    <section className={`${styles.savingsCard} ${report.netSavings < 0 ? styles.savingsDeficit : ''}`}>
      <div className={styles.savingsTopRow}>
        <span className={styles.savingsBadge}>
          {report.netSavings >= 0 ? <CheckCircleFill size={13} /> : <ExclamationCircleFill size={13} />}
          {report.netSavings >= 0 ? 'Period Net Savings' : 'Period Net Deficit'}
        </span>
        <span className={styles.savingsIcon}><PiggyBankFill size={21} /></span>
      </div>

      <div className={styles.savingsMainRow}>
        <div className={styles.savingsMainCopy}>
          <div className={styles.savingsAmount}>{formatCurrency(report.netSavings)}</div>
          <div className={styles.savingsCaption}>Net for {periodLabel}</div>
          <div className={styles.savingsPills}>
            <span className={styles.savingsRatePill}>{savingsRate.toFixed(1)}% of income</span>
            {expenseChange === null ? (
              <span className={styles.comparisonPill}>No earlier period to compare</span>
            ) : (
              <span className={`${styles.comparisonPill} ${expenseChange <= 0 ? styles.comparisonGood : styles.comparisonBad}`}>
                {expenseChange <= 0 ? '↓' : '↑'} {Math.abs(expenseChange).toFixed(1)}% spend vs {previousPeriodLabel}
              </span>
            )}
          </div>
        </div>
        <div className={styles.savingsRing} aria-label={`${savingsRate.toFixed(1)} percent of income`}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="40" className={styles.ringTrack} />
            <circle
              cx="50"
              cy="50"
              r="40"
              className={styles.ringProgress}
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringCircumference - (ringRate / 100) * ringCircumference}
            />
          </svg>
          <span className={styles.ringLabel}>
            <strong>{savingsRate.toFixed(1)}%</strong>
            <small>of income</small>
          </span>
        </div>
      </div>

      <div className={styles.totalsGrid}>
        <div className={styles.totalTile}>
          <span className={`${styles.totalIcon} ${styles.incomeIcon}`}><ArrowDownLeft size={16} /></span>
          <span><small>Total Income</small><strong className={styles.incomeAmount}>{formatCurrency(report.incomeTotal)}</strong></span>
        </div>
        <div className={styles.totalTile}>
          <span className={`${styles.totalIcon} ${styles.expenseIcon}`}><ArrowUpRight size={16} /></span>
          <span><small>Total Expense</small><strong className={styles.expenseAmount}>{formatCurrency(report.expenseTotal)}</strong></span>
        </div>
        <div className={styles.totalTile}>
          <span className={`${styles.totalIcon} ${styles.cashIcon}`}><ArrowUpRight size={16} /></span>
          <span><small>Cash Spend</small><strong className={styles.cashAmount}>{formatCurrency(report.cashExpenseTotal)}</strong></span>
        </div>
        <div className={styles.totalTile}>
          <span className={`${styles.totalIcon} ${styles.cardIcon}`}><ArrowUpRight size={16} /></span>
          <span><small>Credit Card Spend</small><strong className={styles.cardAmount}>{formatCurrency(report.creditCardTotal)}</strong></span>
        </div>
      </div>

      <div className={styles.cashflowTrack} aria-label={`${periodLabel} expense payment method breakdown`}>
        {totalExpenses > 0 && (
          <>
            <span className={styles.cashflowCash} style={{ width: `${cashShare}%` }} />
            <span className={styles.cashflowCard} style={{ width: `${cardShare}%` }} />
            <span className={styles.cashflowOther} style={{ width: `${otherShare}%` }} />
          </>
        )}
      </div>
      <div className={styles.cashflowLegend}>
        <span><i className={styles.legendCash} />Cash ({formatCompactCurrency(report.cashExpenseTotal)})</span>
        <span><i className={styles.legendCard} />Credit card ({formatCompactCurrency(report.creditCardTotal)})</span>
        <span><i className={styles.legendOther} />Other ({formatCompactCurrency(otherExpenseTotal)})</span>
      </div>
    </section>
  );
}

PeriodSummary.propTypes = {
  report: PropTypes.shape({
    incomeTotal: PropTypes.number.isRequired,
    expenseTotal: PropTypes.number.isRequired,
    cashExpenseTotal: PropTypes.number.isRequired,
    creditCardTotal: PropTypes.number.isRequired,
    otherExpenseTotal: PropTypes.number.isRequired,
    netSavings: PropTypes.number.isRequired,
  }).isRequired,
  periodLabel: PropTypes.string.isRequired,
  previousPeriodLabel: PropTypes.string.isRequired,
  expenseChange: PropTypes.number,
  formatCurrency: PropTypes.func.isRequired,
  formatCompactCurrency: PropTypes.func.isRequired,
};

export default PeriodSummary;
