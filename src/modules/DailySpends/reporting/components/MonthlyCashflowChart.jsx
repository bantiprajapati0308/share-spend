import { useMemo } from 'react';
import PropTypes from 'prop-types';
import { Bar } from 'react-chartjs-2';
import '../../../../components/charts/chartSetup';
import styles from '../../styles/YearlyReport.module.scss';

const getExpenseChange = (currentMonth, previousMonth) => {
  if (!previousMonth || previousMonth.expense === 0) {
    return currentMonth.expense === 0 && previousMonth ? 0 : null;
  }
  return ((currentMonth.expense - previousMonth.expense) / previousMonth.expense) * 100;
};

const getExpenseChangeLabel = (monthIndex, months) => {
  if (monthIndex === 0) return 'No previous-month comparison';

  const currentMonth = months[monthIndex];
  const previousMonth = months[monthIndex - 1];
  const change = getExpenseChange(currentMonth, previousMonth);
  if (change === null) return 'Unavailable (previous month had no expenses)';

  const prefix = change > 0 ? '+' : '';
  return `${prefix}${change.toFixed(1)}% vs ${previousMonth.name} ${previousMonth.year}`;
};

function MonthlyCashflowChart({
  report,
  periodLabel,
  selectedMonth,
  setSelectedMonth,
  topCategoryName,
  formatCurrency,
  formatCompactCurrency,
}) {
  const expenseChanges = useMemo(() => report.monthly.map((month, index) => (
    index === 0 ? null : getExpenseChange(month, report.monthly[index - 1])
  )), [report.monthly]);
  const percentageRange = useMemo(() => {
    const largestChange = Math.max(0, ...expenseChanges
      .filter((change) => change !== null)
      .map((change) => Math.abs(change)));
    return Math.max(10, Math.ceil(largestChange / 10) * 10);
  }, [expenseChanges]);
  const chartData = useMemo(() => ({
    labels: report.monthly.map((month) => `${month.name} ${month.year}`),
    datasets: [
      {
        type: 'bar',
        label: 'Income',
        data: report.monthly.map((month) => month.income),
        backgroundColor: '#16a34a',
        borderRadius: 4,
        borderSkipped: false,
        categoryPercentage: 0.68,
        barPercentage: 0.82,
        yAxisID: 'amount',
      },
      {
        type: 'bar',
        label: 'Expenses',
        data: report.monthly.map((month) => month.expense),
        backgroundColor: '#6366f1',
        borderRadius: 4,
        borderSkipped: false,
        categoryPercentage: 0.68,
        barPercentage: 0.82,
        yAxisID: 'amount',
      },
      {
        type: 'line',
        label: 'Expense change',
        data: expenseChanges,
        borderColor: '#f97316',
        backgroundColor: '#f97316',
        borderWidth: 2.5,
        pointRadius: 3.5,
        pointHoverRadius: 5,
        pointBackgroundColor: '#f97316',
        pointBorderColor: '#fff',
        pointBorderWidth: 1.5,
        tension: 0.32,
        spanGaps: false,
        yAxisID: 'percentage',
      },
    ],
  }), [expenseChanges, report.monthly]);
  const chartOptions = useMemo(() => ({
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          usePointStyle: true,
          boxWidth: 8,
          padding: 16,
          color: '#475569',
          font: { size: 10, weight: '600' },
        },
      },
      tooltip: {
        callbacks: {
          label: (context) => {
            if (context.dataset.yAxisID === 'percentage') {
              const value = context.parsed.y;
              if (value === null) return `${context.dataset.label}: unavailable`;
              return `${context.dataset.label}: ${value > 0 ? '+' : ''}${value.toFixed(1)}%`;
            }
            return `${context.dataset.label}: ${formatCurrency(context.parsed.y)}`;
          },
          afterBody: (items) => {
            const monthIndex = items[0]?.dataIndex;
            if (monthIndex === undefined) return [];
            return [`Expense change: ${getExpenseChangeLabel(monthIndex, report.monthly)}`];
          },
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          autoSkip: false,
          maxRotation: 0,
          minRotation: 0,
          color: '#64748b',
          font: { size: 9, weight: '600' },
        },
      },
      amount: {
        type: 'linear',
        position: 'left',
        beginAtZero: true,
        title: { display: true, text: 'Amount', color: '#64748b', font: { size: 10 } },
        grid: { color: '#edf1f7' },
        border: { display: false },
        ticks: {
          color: '#64748b',
          callback: (value) => formatCompactCurrency(value),
        },
      },
      percentage: {
        type: 'linear',
        position: 'right',
        beginAtZero: false,
        suggestedMin: -percentageRange,
        suggestedMax: percentageRange,
        title: { display: true, text: 'Expense change', color: '#f97316', font: { size: 10 } },
        grid: { drawOnChartArea: false },
        border: { display: false },
        ticks: {
          color: '#f97316',
          callback: (value) => `${value}%`,
        },
      },
    },
  }), [formatCompactCurrency, formatCurrency, percentageRange, report.monthly]);

  const handleChartClick = (_, elements) => {
    const monthIndex = elements[0]?.index;
    if (monthIndex === undefined) return;
    setSelectedMonth((current) => current === monthIndex ? null : monthIndex);
  };

  const selectedMonthData = selectedMonth === null ? null : report.monthly[selectedMonth];
  const summaryText = selectedMonthData
    ? `Selected: ${selectedMonthData.name} ${selectedMonthData.year} — Income ${formatCurrency(selectedMonthData.income)} · Expenses ${formatCurrency(selectedMonthData.expense)} · Expense change ${getExpenseChangeLabel(selectedMonth, report.monthly)} · Top: ${selectedMonthData.topCategory}`
    : `${periodLabel} — Income ${formatCurrency(report.incomeTotal)} · Expenses ${formatCurrency(report.expenseTotal)} · Top: ${topCategoryName}`;

  return (
    <section className={styles.reportCard}>
      <div className={styles.sectionHeading}>
        <div>
          <h2>{report.monthly.length}-Month Cashflow</h2>
          <p>Income and expenses by month, with month-over-month expense change.</p>
        </div>
      </div>

      <div className={styles.chartScroll}>
        <div
          className={styles.cashflowChart}
          style={{ minWidth: `${Math.max(1, report.monthly.length) * 76}px` }}
        >
          <Bar data={chartData} options={chartOptions} onClick={handleChartClick} />
        </div>
      </div>

      <div className={styles.selectedMonthSummary}>
        <span className={styles.selectedMonthText}>
          <i />
          {summaryText}
        </span>
        {selectedMonth !== null && (
          <button type="button" onClick={() => setSelectedMonth(null)}>Full Period</button>
        )}
      </div>
    </section>
  );
}

MonthlyCashflowChart.propTypes = {
  report: PropTypes.shape({
    incomeTotal: PropTypes.number.isRequired,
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
  selectedMonth: PropTypes.oneOfType([PropTypes.number, PropTypes.oneOf([null])]),
  setSelectedMonth: PropTypes.func.isRequired,
  topCategoryName: PropTypes.string.isRequired,
  formatCurrency: PropTypes.func.isRequired,
  formatCompactCurrency: PropTypes.func.isRequired,
};

export default MonthlyCashflowChart;
