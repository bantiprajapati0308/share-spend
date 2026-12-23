import PropTypes from 'prop-types';
import { ArrowDownRight, ArrowUpRight, PiggyBank, Wallet2 } from 'react-bootstrap-icons';
import { formatYearlyCurrency } from '../../yearlyReportUtils';
import { getNetPositionLabel } from '../../monthlyComparisonUtils';
import KeyShiftHighlights from './KeyShiftHighlights';
import styles from '../../MonthlyComparison.module.scss';
import { categoryChangePropType, monthlyMetricsPropType } from './propTypes';

const getDeltaTone = (metric, change) => {
  if (change === 0) return styles.neutralText;
  const isImprovement = metric === 'income' ? change > 0 : change < 0;
  return isImprovement ? styles.savingText : styles.increaseText;
};

const getDeltaLabel = (change, baselineLabel) => {
  if (change === 0) return `No change vs ${baselineLabel}`;
  return `${change > 0 ? '+' : '−'}${formatYearlyCurrency(Math.abs(change))} vs ${baselineLabel}`;
};

const getAllocationSegments = (metrics) => {
  const segments = [
    { key: 'upi', label: 'UPI', amount: metrics.paymentBreakdown.upi },
    {
      key: 'creditCard',
      label: 'Credit Card',
      amount: metrics.paymentBreakdown.creditCard,
    },
    {
      key: 'cash',
      label: 'Cash',
      amount: metrics.paymentBreakdown.cash,
    },
  ];

  if (metrics.netSaved > 0) {
    segments.push({
      key: 'saved',
      label: 'Savings',
      amount: metrics.netSaved,
    });
  }

  const totalAmount = segments.reduce((total, segment) => total + Math.max(0, segment.amount), 0);
  return segments.map((segment) => {
    const width = totalAmount > 0
      ? Math.min(100, Math.max(0, (segment.amount / totalAmount) * 100))
      : 0;
    return { ...segment, width };
  });
};

function MetricCard({ title, icon, metric, baseline, current, baselineLabel }) {
  const isIncome = metric === 'income';
  const change = isIncome
    ? current.incomeTotal - baseline.incomeTotal
    : current.expenseTotal - baseline.expenseTotal;

  return (
    <article className={`${styles.metricCard} ${isIncome ? styles.incomeMetric : styles.expenseMetric}`}>
      <div className={styles.metricCardHeading}>
        <span className={styles.metricIcon}>{icon}</span>
        <h3>{title}</h3>
      </div>
      <div className={styles.metricComparisonValues}>
        <div>
          <small>{current.periodLabel}</small>
          <strong>{formatYearlyCurrency(isIncome ? current.incomeTotal : current.expenseTotal)}</strong>
        </div>
        <div>
          <small>{baselineLabel}</small>
          <strong>{formatYearlyCurrency(isIncome ? baseline.incomeTotal : baseline.expenseTotal)}</strong>
        </div>
      </div>
      <p className={`${styles.metricChange} ${getDeltaTone(metric, change)}`}>
        {getDeltaLabel(change, baselineLabel)}
      </p>
    </article>
  );
}

function AllocationBar({ metrics, label }) {
  const segments = getAllocationSegments(metrics);
  const colorByKey = {
    cash: styles.allocationCash,
    upi: styles.allocationUpi,
    creditCard: styles.allocationCreditCard,
    saved: styles.allocationSaved,
  };

  return (
    <div className={styles.allocationMonth}>
      <div className={styles.allocationMonthLabel}>
        <strong>{label}</strong>
        <span>{formatYearlyCurrency(metrics.incomeTotal)} income</span>
      </div>
      {metrics.incomeTotal > 0 ? (
        <div className={styles.allocationTrack} aria-label={`${label} income allocation`}>
          {segments.map((segment) => (
            <span
              key={segment.key}
              className={colorByKey[segment.key]}
              style={{ width: `${segment.width}%` }}
              title={`${segment.label}: ${formatYearlyCurrency(segment.amount)}`}
            />
          ))}
        </div>
      ) : (
        <p className={styles.noIncomeMessage}>No income recorded for allocation.</p>
      )}
      <div className={styles.allocationLegend}>
        {segments.map((segment) => (
          <span key={segment.key}>
            <i className={colorByKey[segment.key]} />
            {segment.label} {formatYearlyCurrency(segment.amount)}
          </span>
        ))}
      </div>
    </div>
  );
}

function ComparisonOverview({
  baseline,
  current,
  baselineLabel,
  currentLabel,
  categoryChanges,
}) {
  const netChange = current.netSaved - baseline.netSaved;
  const netTone = netChange > 0
    ? styles.savingText
    : netChange < 0
      ? styles.increaseText
      : styles.neutralText;
  const currentPositionTone = current.netSaved === baseline.netSaved
    ? styles.neutralText
    : current.netSaved > baseline.netSaved
      ? styles.savingText
      : styles.increaseText;
  const baselinePositionTone = baseline.netSaved === current.netSaved
    ? styles.neutralText
    : baseline.netSaved > current.netSaved
      ? styles.savingText
      : styles.increaseText;
  const savingsRateLabel = current.netSaved < 0
    ? current.incomeTotal > 0
      ? `${Math.abs(current.savingsRate).toFixed(0)}% overspent`
      : 'Overspend'
    : `${current.savingsRate.toFixed(0)}% saved`;

  return (
    <div className={styles.overviewContent}>
      <section className={styles.savingsHero} aria-label="Net savings comparison">
        <div className={styles.savingsHeroTop}>
          <div className={styles.heroIcon}><PiggyBank size={20} /></div>
          <div>
            <span className={styles.sectionEyebrow}>NET SAVINGS</span>
            <p>Income minus full paid expenses</p>
          </div>
          <span className={`${styles.savingsRate} ${current.netSaved < 0 ? styles.savingsRateDeficit : ''}`}>
            {savingsRateLabel}
          </span>
        </div>
        <div className={styles.savingsHeroValues}>
          <div>
            <small>{currentLabel}</small>
            <strong className={currentPositionTone}>
              {formatYearlyCurrency(Math.abs(current.netSaved))}
            </strong>
            <span className={`${styles.netPositionLabel} ${currentPositionTone}`}>
              {getNetPositionLabel(current.netSaved)}
            </span>
          </div>
          <div className={styles.heroBaseline}>
            <small>{baselineLabel}</small>
            <strong className={baselinePositionTone}>
              {formatYearlyCurrency(Math.abs(baseline.netSaved))}
            </strong>
            <span className={`${styles.netPositionLabel} ${baselinePositionTone}`}>
              {getNetPositionLabel(baseline.netSaved)}
            </span>
          </div>
        </div>
        <div className={styles.netChange}>
          {netChange > 0 ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
          <span className={netTone}>
            {getDeltaLabel(netChange, baselineLabel)}
          </span>
        </div>
      </section>

      <div className={styles.metricsGrid}>
        <MetricCard
          title="Income"
          icon={<Wallet2 size={16} />}
          metric="income"
          baseline={baseline}
          current={current}
          baselineLabel={baselineLabel}
        />
        <MetricCard
          title="Expenses"
          icon={<ArrowDownRight size={16} />}
          metric="expense"
          baseline={baseline}
          current={current}
          baselineLabel={baselineLabel}
        />
      </div>

      <section className={styles.allocationSection}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.sectionEyebrow}>WHERE YOUR INCOME WENT</span>
            <h2>Payment allocation</h2>
          </div>
        </div>
        <AllocationBar metrics={baseline} label={baselineLabel} />
        <AllocationBar metrics={current} label={currentLabel} />
        <p className={styles.allocationNote}>
          Cash, UPI, and credit card are shown. Savings appears only when income exceeds expenses.
        </p>
      </section>

      <KeyShiftHighlights
        baseline={baseline}
        current={current}
        baselineLabel={baselineLabel}
        categoryChanges={categoryChanges}
      />
    </div>
  );
}

MetricCard.propTypes = {
  title: PropTypes.string.isRequired,
  icon: PropTypes.node.isRequired,
  metric: PropTypes.oneOf(['income', 'expense']).isRequired,
  baseline: monthlyMetricsPropType.isRequired,
  current: monthlyMetricsPropType.isRequired,
  baselineLabel: PropTypes.string.isRequired,
};

AllocationBar.propTypes = {
  metrics: monthlyMetricsPropType.isRequired,
  label: PropTypes.string.isRequired,
};

ComparisonOverview.propTypes = {
  baseline: monthlyMetricsPropType.isRequired,
  current: monthlyMetricsPropType.isRequired,
  baselineLabel: PropTypes.string.isRequired,
  currentLabel: PropTypes.string.isRequired,
  categoryChanges: PropTypes.arrayOf(categoryChangePropType).isRequired,
};

export default ComparisonOverview;
