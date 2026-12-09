import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Spinner } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { dailySpendsApi } from '../../../services/api/dailySpendsApi';
import { categoryLimitsApi } from '../../../services/api/categoriesApi';
import { REPORT_MONTHS } from './yearlyReportUtils';
import {
  averageMonthMetrics,
  buildMonthMetrics,
  getMonthDateRange,
  getMonthLabel,
  getMonthPeriodFromKey,
  getMonthPeriodKey,
  getThreeMonthBaseline,
} from './monthlyComparisonUtils';
import ComparisonHeader, { ROLLING_AVERAGE } from './components/monthlyComparison/ComparisonHeader';
import ComparisonOverview from './components/monthlyComparison/ComparisonOverview';
import CategoryComparisonSection from './components/monthlyComparison/CategoryComparisonSection';
import CategoryDetailsDrawer from './components/monthlyComparison/CategoryDetailsDrawer';
import ShareComparisonModal from './components/monthlyComparison/ShareComparisonModal';
import styles from './MonthlyComparison.module.scss';

const loadMonthTransactions = async (period) => {
  const dateRange = getMonthDateRange(period);
  const result = await dailySpendsApi.getTransactions(dateRange);
  if (!result.success) {
    throw new Error(result.error || `Could not load ${getMonthLabel(period)}.`);
  }
  if (!Array.isArray(result.data)) {
    throw new Error(`The transaction response for ${getMonthLabel(period)} was invalid.`);
  }
  return { period, transactions: result.data };
};

const mergeCategoryChanges = (baselineCategories, currentCategories) => {
  const categoriesByKey = new Map();
  baselineCategories.forEach((category) => {
    categoriesByKey.set(category.key, {
      key: category.key,
      id: category.id,
      type: category.type,
      name: category.name,
      icon: category.icon,
      firstAmount: category.amount,
      secondAmount: 0,
      firstCategory: category,
      secondCategory: null,
    });
  });
  currentCategories.forEach((category) => {
    const existing = categoriesByKey.get(category.key);
    if (existing) {
      existing.secondAmount = category.amount;
      existing.secondCategory = category;
      existing.icon = category.icon || existing.icon;
    } else {
      categoriesByKey.set(category.key, {
        key: category.key,
        id: category.id,
        type: category.type,
        name: category.name,
        icon: category.icon,
        firstAmount: 0,
        secondAmount: category.amount,
        firstCategory: null,
        secondCategory: category,
      });
    }
  });

  return [...categoriesByKey.values()]
    .map((category) => ({
      ...category,
      change: category.secondAmount - category.firstAmount,
      limit: category.secondCategory?.limit || null,
    }))
    .sort((left, right) => (right.firstAmount + right.secondAmount) - (left.firstAmount + left.secondAmount));
};

function MonthlyComparison() {
  const navigate = useNavigate();
  const now = new Date();
  const currentYear = now.getFullYear();
  const todayDay = now.getDate();
  const currentPeriod = getMonthPeriodKey({ year: currentYear, month: now.getMonth() });
  const [firstPeriod, setFirstPeriod] = useState(currentPeriod - 1);
  const [secondPeriod, setSecondPeriod] = useState(currentPeriod);
  const [years, setYears] = useState([currentYear, currentYear - 1]);
  const [yearsLoaded, setYearsLoaded] = useState(false);
  const [yearsLoading, setYearsLoading] = useState(true);
  const [yearsError, setYearsError] = useState('');
  const [yearsRetryKey, setYearsRetryKey] = useState(0);
  const [comparison, setComparison] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [paceMode, setPaceMode] = useState('full');
  const [categoryType, setCategoryType] = useState('spend');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [categoryLimits, setCategoryLimits] = useState([]);
  const [limitsError, setLimitsError] = useState('');
  const [limitsRetryKey, setLimitsRetryKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setYearsLoading(true);
    setYearsError('');

    dailySpendsApi.getTransactionYears().then((result) => {
      if (!result.success) {
        throw new Error(result.error || 'Could not load available transaction years.');
      }
      if (!Array.isArray(result.data)) {
        throw new Error('The available transaction years response was invalid.');
      }
      if (cancelled) return;

      const availableYears = result.data.filter((year) => (
        Number.isInteger(year) && year >= 1900 && year <= currentYear
      ));
      const firstYear = Math.min(currentYear - 1, ...availableYears);
      setYears(Array.from(
        { length: currentYear - firstYear + 1 },
        (_, index) => currentYear - index
      ));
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
    let cancelled = false;
    setLimitsError('');

    categoryLimitsApi.getCategoryLimits().then((result) => {
      if (!result.success) {
        throw new Error(result.error || 'Could not load category budget targets.');
      }
      if (!Array.isArray(result.data)) {
        throw new Error('The category budget response was invalid.');
      }
      if (!cancelled) setCategoryLimits(result.data);
    }).catch((loadError) => {
      if (!cancelled) {
        setCategoryLimits([]);
        setLimitsError(loadError.message || 'Could not load category budget targets.');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [limitsRetryKey]);

  useEffect(() => {
    if (!yearsLoaded || yearsError) return undefined;
    let cancelled = false;
    setIsLoading(true);
    setError('');
    setComparison(null);

    const selectedPeriod = getMonthPeriodFromKey(secondPeriod);
    const baselinePeriods = firstPeriod === ROLLING_AVERAGE
      ? getThreeMonthBaseline(selectedPeriod)
      : [getMonthPeriodFromKey(firstPeriod)];

    Promise.all([
      Promise.all(baselinePeriods.map(loadMonthTransactions)),
      loadMonthTransactions(selectedPeriod),
    ])
      .then(([baseline, current]) => {
        if (!cancelled) setComparison({ baseline, current });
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

  const monthOptions = useMemo(() => years.flatMap((year) =>
    REPORT_MONTHS.map((label, month) => ({
      value: getMonthPeriodKey({ year, month }),
      label: `${label} ${year}`,
    }))
  ).filter(({ value }) => value <= currentPeriod)
    .sort((left, right) => right.value - left.value), [years, currentPeriod]);

  const metrics = useMemo(() => {
    if (!comparison) return null;
    const dayCutoff = paceMode === 'same-day' ? todayDay : null;
    const options = { dayCutoff, limits: categoryLimits };
    const baselineMonthlyMetrics = comparison.baseline.map(({ period, transactions }) => (
      buildMonthMetrics(transactions, period, options)
    ));
    const baseline = firstPeriod === ROLLING_AVERAGE
      ? averageMonthMetrics(baselineMonthlyMetrics)
      : baselineMonthlyMetrics[0];
    const current = buildMonthMetrics(
      comparison.current.transactions,
      comparison.current.period,
      options
    );
    return { baseline, current };
  }, [comparison, firstPeriod, paceMode, categoryLimits, todayDay]);

  const categoryChanges = useMemo(() => {
    if (!metrics) return [];
    return mergeCategoryChanges(metrics.baseline.categories, metrics.current.categories);
  }, [metrics]);

  const categories = useMemo(
    () => categoryChanges.filter((category) => category.type === categoryType),
    [categoryChanges, categoryType]
  );
  const baselineLabel = firstPeriod === ROLLING_AVERAGE
    ? '3-Mo Rolling Avg'
    : metrics?.baseline.periodLabel || '';
  const currentLabel = metrics?.current.periodLabel || '';
  const paceLabel = paceMode === 'same-day' ? `Same-day pace through day ${todayDay}` : 'Full month';

  if (yearsLoading || (isLoading && !comparison)) {
    return (
      <div className={styles.comparisonPage}>
        <div className={styles.loadingState}>
          <Spinner animation="border" role="status" />
          <span>Loading your monthly comparison...</span>
        </div>
      </div>
    );
  }

  if (yearsError) {
    return (
      <div className={styles.comparisonPage}>
        <Alert variant="danger">
          <Alert.Heading>Could not load report periods</Alert.Heading>
          <p>{yearsError}</p>
          <Button variant="outline-danger" onClick={() => setYearsRetryKey((key) => key + 1)}>
            Try again
          </Button>
        </Alert>
      </div>
    );
  }

  return (
    <div className={styles.comparisonPage}>
      <ComparisonHeader
        firstPeriod={firstPeriod}
        secondPeriod={secondPeriod}
        monthOptions={monthOptions}
        onFirstPeriodChange={setFirstPeriod}
        onSecondPeriodChange={setSecondPeriod}
        onSwapPeriods={() => {
          setFirstPeriod(secondPeriod);
          setSecondPeriod(firstPeriod);
        }}
        isRollingAverage={firstPeriod === ROLLING_AVERAGE}
        paceMode={paceMode}
        onPaceModeChange={setPaceMode}
        dayCutoff={todayDay}
        onBack={() => navigate('/reports')}
        onShare={() => setIsShareModalOpen(true)}
      />

      {limitsError && (
        <Alert variant="warning" className={styles.reportAlert}>
          Category budget targets are unavailable, so budget indicators are hidden. {limitsError}
          <Button
            variant="link"
            className={styles.alertRetryButton}
            onClick={() => setLimitsRetryKey((key) => key + 1)}
          >
            Retry
          </Button>
        </Alert>
      )}

      {isLoading && (
        <div className={styles.inlineLoading}>
          <Spinner animation="border" size="sm" />
          <span>Updating selected months...</span>
        </div>
      )}

      {error && (
        <Alert variant="danger" className={styles.reportAlert}>
          <Alert.Heading>Could not load the comparison</Alert.Heading>
          <p>{error}</p>
          <Button variant="outline-danger" onClick={() => setRetryKey((key) => key + 1)}>
            Try again
          </Button>
        </Alert>
      )}

      {!comparison && !error && !isLoading && (
        <Alert variant="info">Select two months to compare your transactions.</Alert>
      )}

      {metrics && (
        <>
          {(metrics.baseline.transactionCount === 0 || metrics.current.transactionCount === 0) && (
            <Alert variant="info" className={styles.dataNotice}>
              One selected period has no recorded transactions. Its totals are shown as zero.
            </Alert>
          )}
          <ComparisonOverview
            baseline={metrics.baseline}
            current={metrics.current}
            baselineLabel={baselineLabel}
            currentLabel={currentLabel}
            categoryChanges={categoryChanges}
          />
          <CategoryComparisonSection
            categories={categories}
            categoryType={categoryType}
            onCategoryTypeChange={setCategoryType}
            baselineLabel={baselineLabel}
            currentLabel={currentLabel}
            onCategoryClick={setSelectedCategory}
          />
          <CategoryDetailsDrawer
            category={selectedCategory}
            show={Boolean(selectedCategory)}
            onHide={() => setSelectedCategory(null)}
            baselineLabel={baselineLabel}
            currentLabel={currentLabel}
          />
          <ShareComparisonModal
            show={isShareModalOpen}
            onHide={() => setIsShareModalOpen(false)}
            baseline={metrics.baseline}
            current={metrics.current}
            baselineLabel={baselineLabel}
            currentLabel={currentLabel}
            categoryChanges={categoryChanges}
            paceLabel={paceLabel}
          />
        </>
      )}
    </div>
  );
}

export default MonthlyComparison;
