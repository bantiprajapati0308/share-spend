import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Spinner } from 'react-bootstrap';
import Select from 'react-select';
import { Bar } from 'react-chartjs-2';
import '../../../components/charts/chartSetup';
import { dailySpendsApi } from '../../../services/api/dailySpendsApi';
import { formatCompactYearlyCurrency, formatYearlyCurrency, getReportDateRange, REPORT_MONTHS } from './yearlyReportUtils';
import { buildMonthlyTotals } from './monthlyComparisonUtils';
import styles from './MonthlyComparison.module.scss';

const MONTH_OPTIONS = REPORT_MONTHS.map((label, month) => ({ label, month }));
const selectStyles = {
  control: (base) => ({
    ...base,
    minHeight: '2.75rem',
    borderColor: '#dbe3ef',
    borderRadius: '0.85rem',
    boxShadow: 'none',
    '&:hover': { borderColor: '#6366f1' },
  }),
  valueContainer: (base) => ({ ...base, padding: '0 0.75rem' }),
  menu: (base) => ({ ...base, zIndex: 30, marginTop: '0.3rem' }),
  menuList: (base) => ({ ...base, maxHeight: '240px', overflowY: 'auto' }),
  option: (base, state) => ({
    ...base,
    padding: '0.6rem 0.8rem',
    color: state.isSelected ? '#fff' : '#334155',
    backgroundColor: state.isSelected ? '#4f46e5' : state.isFocused ? '#eef2ff' : '#fff',
  }),
};

const periodParts = (period) => ({
  year: Math.floor(period / 12),
  month: period % 12,
});

const loadMonthTransactions = async (period) => {
  const { year, month } = periodParts(period);
  const dateRange = getReportDateRange(year, month, year, month);
  const result = await dailySpendsApi.getTransactions(dateRange);
  if (!result.success) throw new Error(result.error || `Could not load ${REPORT_MONTHS[month]} ${year}.`);
  if (!Array.isArray(result.data)) throw new Error(`The transaction response for ${REPORT_MONTHS[month]} ${year} was invalid.`);
  return buildMonthlyTotals(result.data);
};

const getPeriodLabel = (period) => {
  const { year, month } = periodParts(period);
  return `${REPORT_MONTHS[month]} ${year}`;
};

const getTrend = (firstAmount, secondAmount, metric, secondLabel) => {
  if (firstAmount === 0 && secondAmount === 0) {
    return { label: 'No activity in either month', tone: 'neutral' };
  }
  if (firstAmount === secondAmount) {
    return { label: 'No change from comparison month', tone: 'neutral' };
  }
  if (secondAmount === 0) {
    return {
      label: `New activity · ${formatYearlyCurrency(firstAmount)}`,
      tone: metric === 'income' ? 'positive' : 'negative',
    };
  }

  const difference = firstAmount - secondAmount;
  const percentage = Math.abs((difference / secondAmount) * 100);
  const isPositiveTrend = metric === 'income' ? difference > 0 : difference < 0;
  return {
    label: `${difference > 0 ? '+' : '−'}${formatYearlyCurrency(Math.abs(difference))} · ${percentage.toFixed(0)}% ${difference > 0 ? 'higher' : 'lower'} than ${secondLabel}`,
    tone: isPositiveTrend ? 'positive' : 'negative',
  };
};

const mergeCategoryTotals = (firstCategories, secondCategories) => {
  const categoriesById = new Map();
  firstCategories.forEach((category) => {
    categoriesById.set(category.id, {
      id: category.id,
      name: category.name,
      firstAmount: category.amount,
      secondAmount: 0,
    });
  });
  secondCategories.forEach((category) => {
    const existing = categoriesById.get(category.id);
    if (existing) {
      existing.secondAmount = category.amount;
    } else {
      categoriesById.set(category.id, {
        id: category.id,
        name: category.name,
        firstAmount: 0,
        secondAmount: category.amount,
      });
    }
  });

  return [...categoriesById.values()]
    .sort((a, b) => (b.firstAmount + b.secondAmount) - (a.firstAmount + a.secondAmount));
};

function MonthlyComparison() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentPeriod = currentYear * 12 + now.getMonth();
  const [firstPeriod, setFirstPeriod] = useState(currentPeriod);
  const [secondPeriod, setSecondPeriod] = useState(currentPeriod - 1);
  const [years, setYears] = useState([currentYear, currentYear - 1]);
  const [yearsLoaded, setYearsLoaded] = useState(false);
  const [yearsLoading, setYearsLoading] = useState(true);
  const [yearsError, setYearsError] = useState('');
  const [yearsRetryKey, setYearsRetryKey] = useState(0);
  const [comparison, setComparison] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [categoryType, setCategoryType] = useState('expense');
  const [hiddenCategoryIds, setHiddenCategoryIds] = useState([]);

  useEffect(() => {
    let cancelled = false;
    setYearsLoading(true);
    setYearsError('');

    dailySpendsApi.getTransactionYears().then((result) => {
      if (!result.success) throw new Error(result.error || 'Could not load available transaction years.');
      if (!Array.isArray(result.data)) throw new Error('The available transaction years response was invalid.');
      if (cancelled) return;

      const availableYears = result.data.filter((year) => (
        Number.isInteger(year) && year >= 1900 && year <= currentYear
      ));
      const firstYear = Math.min(currentYear - 1, ...availableYears);
      setYears(Array.from({ length: currentYear - firstYear + 1 }, (_, index) => currentYear - index));
      setYearsLoaded(true);
    }).catch((loadError) => {
      if (!cancelled) {
        setYearsError(loadError.message || 'Could not load available transaction years.');
        setYearsLoaded(true);
      }
    }).finally(() => {
      if (!cancelled) setYearsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [currentYear, yearsRetryKey]);

  useEffect(() => {
    if (!yearsLoaded || yearsError) return undefined;
    let cancelled = false;
    setIsLoading(true);
    setError('');
    setComparison(null);

    Promise.all([loadMonthTransactions(firstPeriod), loadMonthTransactions(secondPeriod)])
      .then(([first, second]) => {
        if (!cancelled) setComparison({ first, second });
      })
      .catch((loadError) => {
        if (!cancelled) setError(loadError.message || 'Could not load the monthly comparison.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [firstPeriod, secondPeriod, retryKey, yearsError, yearsLoaded]);

  const periods = useMemo(() => years.flatMap((year) => MONTH_OPTIONS.map(({ label, month }) => ({
    value: year * 12 + month,
    label: `${label} ${year}`,
  }))), [years]);
  const firstOptions = periods.filter(({ value }) => value !== secondPeriod);
  const secondOptions = periods.filter(({ value }) => value !== firstPeriod);
  const firstLabel = getPeriodLabel(firstPeriod);
  const secondLabel = getPeriodLabel(secondPeriod);

  const categories = useMemo(() => {
    if (!comparison) return [];
    const categoryKey = categoryType === 'income' ? 'incomeCategories' : 'expenseCategories';
    return mergeCategoryTotals(comparison.first[categoryKey], comparison.second[categoryKey]);
  }, [categoryType, comparison]);

  useEffect(() => {
    setHiddenCategoryIds([]);
  }, [categoryType, firstPeriod, secondPeriod]);

  const visibleCategories = useMemo(
    () => categories.filter((category) => !hiddenCategoryIds.includes(category.id)),
    [categories, hiddenCategoryIds]
  );

  const chartData = useMemo(() => ({
    labels: visibleCategories.map((category) => category.name),
    datasets: [
      {
        label: firstLabel,
        data: visibleCategories.map((category) => category.firstAmount),
        backgroundColor: '#4f46e5',
        borderRadius: 6,
        borderSkipped: false,
        barThickness: 14,
        maxBarThickness: 18,
      },
      {
        label: secondLabel,
        data: visibleCategories.map((category) => category.secondAmount),
        backgroundColor: '#14b8a6',
        borderRadius: 6,
        borderSkipped: false,
        barThickness: 14,
        maxBarThickness: 18,
      },
    ],
  }), [visibleCategories, firstLabel, secondLabel]);

  const chartOptions = useMemo(() => ({
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        display: true,
        position: 'bottom',
        labels: { usePointStyle: true, boxWidth: 8, padding: 18, color: '#475569' },
      },
      tooltip: {
        callbacks: {
          label: (context) => `${context.dataset.label}: ${formatYearlyCurrency(context.parsed.x)}`,
        },
      },
    },
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: '#edf1f7' },
        border: { display: false },
        ticks: {
          color: '#64748b',
          callback: (value) => formatCompactYearlyCurrency(value),
        },
      },
      y: {
        grid: { display: false },
        border: { display: false },
        ticks: { color: '#334155', autoSkip: false },
      },
    },
  }), []);

  const handlePeriodChange = (setter) => (selected) => {
    if (selected) setter(selected.value);
  };

  return (
    <main className={styles.comparisonPage} id="monthly-comparison-panel" role="tabpanel" aria-labelledby="monthly-comparison-tab">
      <header className={styles.comparisonHeader}>
        <span className={styles.comparisonEyebrow}>MONTH OVER MONTH</span>
        <h1>Monthly Comparison</h1>
        <p>Compare income, spending, and category trends side by side.</p>
      </header>

      <section className={styles.periodPicker} aria-label="Choose months to compare">
        <div className={styles.periodField}>
          <label htmlFor="comparison-first-month">Compare month</label>
          <Select
            inputId="comparison-first-month"
            aria-label="First month to compare"
            options={firstOptions}
            value={firstOptions.find(({ value }) => value === firstPeriod)}
            onChange={handlePeriodChange(setFirstPeriod)}
            styles={selectStyles}
            isSearchable={false}
            maxMenuHeight={240}
            menuPlacement="auto"
            isDisabled={yearsLoading || Boolean(yearsError)}
          />
        </div>
        <span className={styles.compareMark} aria-hidden="true">VS</span>
        <div className={styles.periodField}>
          <label htmlFor="comparison-second-month">Compare with</label>
          <Select
            inputId="comparison-second-month"
            aria-label="Second month to compare"
            options={secondOptions}
            value={secondOptions.find(({ value }) => value === secondPeriod)}
            onChange={handlePeriodChange(setSecondPeriod)}
            styles={selectStyles}
            isSearchable={false}
            maxMenuHeight={240}
            menuPlacement="auto"
            isDisabled={yearsLoading || Boolean(yearsError)}
          />
        </div>
      </section>

      {yearsError ? (
        <Alert variant="danger" className={styles.comparisonAlert}>
          <div>{yearsError}</div>
          <Button variant="outline-danger" size="sm" className="mt-2" onClick={() => setYearsRetryKey((key) => key + 1)}>
            Try again
          </Button>
        </Alert>
      ) : yearsLoading || isLoading ? (
        <div className={styles.loadingState} role="status">
          <Spinner animation="border" size="sm" />
          <span>{yearsLoading ? 'Loading available months…' : 'Loading your monthly comparison…'}</span>
        </div>
      ) : error ? (
        <Alert variant="danger" className={styles.comparisonAlert}>
          <div>{error}</div>
          <Button variant="outline-danger" size="sm" className="mt-2" onClick={() => setRetryKey((key) => key + 1)}>
            Try again
          </Button>
        </Alert>
      ) : comparison ? (
        <>
          <section className={styles.summaryGrid} aria-label="Monthly totals comparison">
            {[
              { key: 'expense', label: 'Expenses', totalKey: 'expenseTotal' },
              { key: 'income', label: 'Income', totalKey: 'incomeTotal' },
            ].map(({ key, label, totalKey }) => {
              const firstAmount = comparison.first[totalKey];
              const secondAmount = comparison.second[totalKey];
              const trend = getTrend(firstAmount, secondAmount, key, secondLabel);
              return (
                <article className={`${styles.summaryCard} ${key === 'income' ? styles.incomeCard : styles.expenseCard}`} key={key}>
                  <div className={styles.summaryHeading}>
                    <span className={styles.summaryDot} />
                    <h2>{label}</h2>
                  </div>
                  <div className={styles.summaryValues}>
                    <div>
                      <span>{firstLabel}</span>
                      <strong>{formatYearlyCurrency(firstAmount)}</strong>
                    </div>
                    <div>
                      <span>{secondLabel}</span>
                      <strong>{formatYearlyCurrency(secondAmount)}</strong>
                    </div>
                  </div>
                  <p className={`${styles.trend} ${styles[trend.tone]}`}>{trend.label}</p>
                </article>
              );
            })}
          </section>

          <section className={styles.categorySection}>
            <header className={styles.categoryHeader}>
              <div>
                <h2>Category comparison</h2>
                <p>See which categories changed between the selected months.</p>
              </div>
              <div className={styles.categoryToggle} role="group" aria-label="Category type">
                <button
                  type="button"
                  className={categoryType === 'expense' ? styles.activeCategory : ''}
                  aria-pressed={categoryType === 'expense'}
                  onClick={() => setCategoryType('expense')}
                >
                  Expenses
                </button>
                <button
                  type="button"
                  className={categoryType === 'income' ? styles.activeCategory : ''}
                  aria-pressed={categoryType === 'income'}
                  onClick={() => setCategoryType('income')}
                >
                  Income
                </button>
              </div>
            </header>

            {categories.length === 0 ? (
              <div className={styles.emptyCategories}>
                <strong>No {categoryType} categories to compare</strong>
                <span>There are no {categoryType} transactions in either selected month.</span>
              </div>
            ) : (
              <>
                <div className={styles.chartArea}>
                  <div className={styles.categoryLegend} role="group" aria-label="Show or hide chart categories">
                    <div className={styles.legendHeading}>
                      <span>Chart categories <small>Tap to hide or show</small></span>
                      <button
                        type="button"
                        onClick={() => setHiddenCategoryIds(
                          hiddenCategoryIds.length === categories.length ? [] : categories.map(({ id }) => id)
                        )}
                      >
                        {hiddenCategoryIds.length === categories.length ? 'Show all' : 'Hide all'}
                      </button>
                    </div>
                    <div className={styles.legendItems}>
                      {categories.map((category) => {
                        const isVisible = !hiddenCategoryIds.includes(category.id);
                        return (
                          <button
                            type="button"
                            className={`${styles.legendItem} ${isVisible ? '' : styles.legendItemHidden}`}
                            key={category.id}
                            aria-pressed={isVisible}
                            aria-label={`${isVisible ? 'Hide' : 'Show'} ${category.name} in chart`}
                            onClick={() => setHiddenCategoryIds((current) => (
                              isVisible
                                ? [...current, category.id]
                                : current.filter((id) => id !== category.id)
                            ))}
                          >
                            <i />
                            {category.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {visibleCategories.length > 0 ? (
                    <div className={styles.chartPlot} style={{ height: `${Math.max(240, visibleCategories.length * 38 + 70)}px` }}>
                      <Bar data={chartData} options={chartOptions} />
                    </div>
                  ) : (
                    <div className={styles.emptyChart}>All categories are hidden. Select a category above to show it.</div>
                  )}
                </div>
                <div className={styles.categoryTableWrap}>
                  <table className={styles.categoryTable}>
                    <thead>
                      <tr>
                        <th scope="col">Category</th>
                        <th scope="col">{firstLabel}</th>
                        <th scope="col">{secondLabel}</th>
                        <th scope="col">Change</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categories.map((category) => {
                        const change = category.firstAmount - category.secondAmount;
                        const changeTone = change > 0 ? styles.negative : change < 0 ? styles.positive : styles.neutral;
                        return (
                          <tr key={category.id}>
                            <th scope="row">{category.name}</th>
                            <td>{formatYearlyCurrency(category.firstAmount)}</td>
                            <td>{formatYearlyCurrency(category.secondAmount)}</td>
                            <td className={changeTone}>
                              {change > 0 ? '+' : change < 0 ? '−' : ''}{formatYearlyCurrency(Math.abs(change))}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      ) : null}
    </main>
  );
}

export default MonthlyComparison;
