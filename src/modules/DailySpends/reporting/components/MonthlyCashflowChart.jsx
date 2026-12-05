import PropTypes from 'prop-types';
import styles from '../../styles/YearlyReport.module.scss';

function MonthlyCashflowChart({
  report,
  periodLabel,
  chartMode,
  setChartMode,
  selectedMonth,
  setSelectedMonth,
  maxChartValue,
  topCategoryName,
  formatCurrency,
}) {
  return (
    <section className={styles.reportCard}>
      <div className={styles.sectionHeading}>
        <div>
          <h2>{report.monthly.length}-Month Cashflow</h2>
          <p>Tap any month to inspect</p>
        </div>
        <div className={styles.chartToggle} role="group" aria-label="Cashflow chart mode">
          <button type="button" className={chartMode === 'expense' ? styles.toggleActive : ''} onClick={() => setChartMode('expense')}>Expenses</button>
          <button type="button" className={chartMode === 'both' ? styles.toggleActive : ''} onClick={() => setChartMode('both')}>Income vs Spend</button>
        </div>
      </div>

      <div className={styles.chartScroll}>
        <div
          className={styles.chartPlot}
          style={{ minWidth: report.monthly.length > 12 ? `${report.monthly.length * 34}px` : '100%' }}
        >
          {report.monthly.map((month, index) => {
            const selected = selectedMonth === index;
            const expenseHeight = month.expense > 0 ? Math.max(5, (month.expense / maxChartValue) * 100) : 0;
            const incomeHeight = month.income > 0 ? Math.max(5, (month.income / maxChartValue) * 100) : 0;
            return (
              <button
                type="button"
                className={`${styles.monthColumn} ${selected ? styles.monthSelected : ''}`}
                key={`${month.year}-${month.name}`}
                onClick={() => setSelectedMonth((current) => current === index ? null : index)}
                title={`${month.name} ${month.year}: Income ${formatCurrency(month.income)}, expenses ${formatCurrency(month.expense)}`}
                aria-label={`${month.name} ${month.year}: income ${formatCurrency(month.income)}, expenses ${formatCurrency(month.expense)}`}
              >
                <span className={styles.bars}>
                  {chartMode === 'expense' ? (
                    <span className={`${styles.expenseBar} ${selected ? styles.expenseBarSelected : ''}`} style={{ height: `${expenseHeight}%` }} />
                  ) : (
                    <>
                      <span className={styles.incomeBar} style={{ height: `${incomeHeight}%` }} />
                      <span className={`${styles.expenseBar} ${selected ? styles.expenseBarSelected : ''}`} style={{ height: `${expenseHeight}%` }} />
                    </>
                  )}
                </span>
                <span className={styles.monthLabel}>{month.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.selectedMonthSummary}>
        <span className={styles.selectedMonthText}>
          <i />
          {selectedMonth === null
            ? `${periodLabel} — Spent ${formatCurrency(report.expenseTotal)} · Top: ${topCategoryName}`
            : `Selected: ${report.monthly[selectedMonth].name} ${report.monthly[selectedMonth].year} — Spent ${formatCurrency(report.monthly[selectedMonth].expense)} · Income ${formatCurrency(report.monthly[selectedMonth].income)} · Top: ${report.monthly[selectedMonth].topCategory}`}
        </span>
        {selectedMonth !== null && (
          <button type="button" onClick={() => setSelectedMonth(null)}>Full Period</button>
        )}
      </div>
      {chartMode === 'both' && (
        <div className={styles.chartLegend}>
          <span><i className={styles.legendIncome} />Income</span>
          <span><i className={styles.legendExpense} />Expenses</span>
        </div>
      )}
    </section>
  );
}

MonthlyCashflowChart.propTypes = {
  report: PropTypes.shape({
    expenseTotal: PropTypes.number.isRequired,
    monthly: PropTypes.arrayOf(PropTypes.shape({
      name: PropTypes.string.isRequired,
      year: PropTypes.number.isRequired,
      income: PropTypes.number.isRequired,
      expense: PropTypes.number.isRequired,
      topCategory: PropTypes.string.isRequired,
    })).isRequired,
  }).isRequired,
  periodLabel: PropTypes.string.isRequired,
  chartMode: PropTypes.string.isRequired,
  setChartMode: PropTypes.func.isRequired,
  selectedMonth: PropTypes.oneOfType([PropTypes.number, PropTypes.oneOf([null])]),
  setSelectedMonth: PropTypes.func.isRequired,
  maxChartValue: PropTypes.number.isRequired,
  topCategoryName: PropTypes.string.isRequired,
  formatCurrency: PropTypes.func.isRequired,
};

export default MonthlyCashflowChart;
