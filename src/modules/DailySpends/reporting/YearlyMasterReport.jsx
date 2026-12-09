import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Modal, Spinner } from 'react-bootstrap';
import {
  ArrowLeft,
  Calendar3,
  Clipboard,
  Download,
  Share,
  Tag,
  XLg,
} from 'react-bootstrap-icons';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import { dailySpendsApi } from '../../../services/api/dailySpendsApi';
import {
  buildYearlyReportData,
  formatCompactYearlyCurrency,
  getPreviousReportDateRange,
  getReportMonthCount,
  getReportDateRange,
  getReportPeriodLabel,
  formatYearlyCurrency,
} from './yearlyReportUtils';
import CategoryBreakdown from './components/CategoryBreakdown';
import CategoryDetailsModal from './components/CategoryDetailsModal';
import MonthlyCashflowChart from './components/MonthlyCashflowChart';
import PeriodSummary from './components/PeriodSummary';
import ReportRangeSelector from './components/ReportRangeSelector';
import styles from '../styles/YearlyReport.module.scss';

const loadPeriodTransactions = async (dateRange, periodLabel) => {
  const { startDate, endDate } = dateRange;
  const result = await dailySpendsApi.getTransactions({ startDate, endDate });
  if (!result.success) throw new Error(result.error || `Could not load transactions for ${periodLabel}.`);
  if (!Array.isArray(result.data)) throw new Error(`The transaction response for ${periodLabel} was invalid.`);
  return result.data;
};

const csvCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;

const getTransactionCategoryId = (transaction) => {
  const categoryName = String(transaction.categoryName || transaction.category || 'Other').trim() || 'Other';
  return String(transaction.categoryId || categoryName);
};

function YearlyMasterReport() {
  const navigate = useNavigate();
  const currentYear = new Date().getFullYear();
  const [years, setYears] = useState([currentYear]);
  const [yearsLoaded, setYearsLoaded] = useState(false);
  const [yearsError, setYearsError] = useState('');
  const [startYear, setStartYear] = useState(currentYear);
  const [startMonth, setStartMonth] = useState(0);
  const [endYear, setEndYear] = useState(currentYear);
  const [endMonth, setEndMonth] = useState(11);
  const [report, setReport] = useState(null);
  const [reportTransactions, setReportTransactions] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedCategoryType, setSelectedCategoryType] = useState('spend');
  const [previousPeriodReport, setPreviousPeriodReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [showExportModal, setShowExportModal] = useState(false);

  const reportYears = useMemo(() => {
    const minYear = Math.min(currentYear, ...years);
    const maxYear = Math.max(currentYear + 1, ...years);
    return Array.from({ length: maxYear - minYear + 1 }, (_, index) => maxYear - index);
  }, [currentYear, years]);
  const reportDateRange = useMemo(
    () => getReportDateRange(startYear, startMonth, endYear, endMonth),
    [endMonth, endYear, startMonth, startYear]
  );
  const previousDateRange = useMemo(
    () => getPreviousReportDateRange(startYear, startMonth, endYear, endMonth),
    [endMonth, endYear, startMonth, startYear]
  );
  const periodLabel = getReportPeriodLabel(startYear, startMonth, endYear, endMonth);
  const previousPeriodLabel = getReportPeriodLabel(
    Number(previousDateRange.startDate.slice(0, 4)),
    Number(previousDateRange.startDate.slice(5, 7)) - 1,
    Number(previousDateRange.endDate.slice(0, 4)),
    Number(previousDateRange.endDate.slice(5, 7)) - 1
  );
  const reportMonthCount = getReportMonthCount(startYear, startMonth, endYear, endMonth);
  const isDefaultRange = startYear === currentYear && startMonth === 0
    && endYear === currentYear && endMonth === 11;

  useEffect(() => {
    let cancelled = false;
    setYearsError('');

    dailySpendsApi.getTransactionYears().then((result) => {
      if (!result.success) throw new Error(result.error || 'Could not load available report years.');
      if (!Array.isArray(result.data)) throw new Error('The available report years response was invalid.');
      if (cancelled) return;

      const availableYears = result.data.filter((year) => Number.isInteger(year) && year >= 1900 && year <= 9999);
      setYears([...new Set([currentYear, ...availableYears])].sort((a, b) => b - a));
      setYearsLoaded(true);
    }).catch((loadError) => {
      if (!cancelled) {
        setYearsError(loadError.message || 'Could not load available report years.');
        setYearsLoaded(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [currentYear, retryKey]);

  useEffect(() => {
    if (!yearsLoaded || yearsError) return undefined;
    let cancelled = false;
    setIsLoading(true);
    setError('');
    setReport(null);
    setReportTransactions([]);
    setSelectedCategory(null);
    setSelectedCategoryType('spend');
    setPreviousPeriodReport(null);
    setSelectedMonth(null);

    const previousStartYear = Number(previousDateRange.startDate.slice(0, 4));
    const previousEndYear = Number(previousDateRange.endDate.slice(0, 4));
    const hasPreviousYear = years.some((year) => year >= previousStartYear && year <= previousEndYear);
    Promise.all([
      loadPeriodTransactions(reportDateRange, periodLabel),
      hasPreviousYear ? loadPeriodTransactions(previousDateRange, previousPeriodLabel) : Promise.resolve([]),
    ]).then(([transactions, previousTransactions]) => {
      if (cancelled) return;
      setReport(buildYearlyReportData(transactions, reportDateRange.startDate, reportDateRange.endDate));
      setReportTransactions(transactions);
      if (hasPreviousYear) {
        setPreviousPeriodReport(buildYearlyReportData(
          previousTransactions,
          previousDateRange.startDate,
          previousDateRange.endDate
        ));
      }
    }).catch((loadError) => {
      if (!cancelled) setError(loadError.message || 'Could not load the yearly report.');
    }).finally(() => {
      if (!cancelled) setIsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [
    endMonth,
    endYear,
    periodLabel,
    previousDateRange,
    previousPeriodLabel,
    reportDateRange,
    retryKey,
    startMonth,
    startYear,
    years,
    yearsError,
    yearsLoaded,
  ]);

  const topCategory = report?.categories[0] || null;
  const previousExpense = previousPeriodReport?.expenseTotal;
  const expenseChange = previousExpense > 0
    ? ((report?.expenseTotal - previousExpense) / previousExpense) * 100
    : null;

  const handleBack = () => navigate('/daily-expenses');

  const openCategoryTransactions = (category, type) => {
    setSelectedCategory(category);
    setSelectedCategoryType(type);
  };

  const selectedCategoryTransactions = useMemo(() => {
    if (!selectedCategory) return [];
    return reportTransactions.filter((transaction) => {
      if (transaction?.isCreditCardCompanion === true || transaction?.type !== selectedCategoryType) return false;
      const amount = Number(transaction?.amount);
      const transactionDate = String(transaction?.date || '').slice(0, 10);
      return Number.isFinite(amount)
        && amount > 0
        && transactionDate >= reportDateRange.startDate
        && transactionDate <= reportDateRange.endDate
        && getTransactionCategoryId(transaction) === selectedCategory.id;
    });
  }, [reportDateRange.endDate, reportDateRange.startDate, reportTransactions, selectedCategory, selectedCategoryType]);

  const openAddForPeriod = () => {
    navigate('/daily-expenses', {
      state: {
        reportStartDate: reportDateRange.startDate,
        reportEndDate: reportDateRange.endDate,
        selectedType: 'spend',
      },
    });
  };

  const copySummary = async () => {
    if (!report) return;
    const summary = [
      `Share Spend — ${periodLabel} Master Report`,
      `Total Income: ${formatYearlyCurrency(report.incomeTotal)}`,
      `Total Expense: ${formatYearlyCurrency(report.expenseTotal)}`,
      `Cash Spend: ${formatYearlyCurrency(report.cashExpenseTotal)}`,
      `Credit Card Spend: ${formatYearlyCurrency(report.creditCardTotal)}`,
      `Other Spend: ${formatYearlyCurrency(report.otherExpenseTotal)}`,
      `Net Savings: ${formatYearlyCurrency(report.netSavings)}`,
      `Top Category: ${topCategory ? `${topCategory.name} (${formatYearlyCurrency(topCategory.amount)})` : 'None'}`,
    ].join('\n');

    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable in this browser.');
      await navigator.clipboard.writeText(summary);
      toast.success('Report copied.');
    } catch (copyError) {
      toast.error(copyError.message || 'Could not copy the report.');
    }
  };

  const downloadCsv = () => {
    if (!report) return;
    const rows = [
      ['Type', 'Category', 'Transactions', 'Total Amount (INR)'],
      ...report.categories.map((category) => ['Expense', category.name, category.count, category.amount]),
      ...report.incomeCategories.map((category) => ['Income', category.name, category.count, category.amount]),
    ];
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ShareSpend_${periodLabel.replaceAll(' ', '_')}_Master_Report.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setShowExportModal(false);
    toast.success(`${periodLabel} report downloaded.`);
  };

  return (
    <main className={styles.reportPage}>

      <div className={styles.reportBody}>
        <ReportRangeSelector
          years={reportYears}
          startYear={startYear}
          startMonth={startMonth}
          endYear={endYear}
          endMonth={endMonth}
          onStartYearChange={setStartYear}
          onStartMonthChange={setStartMonth}
          onEndYearChange={setEndYear}
          onEndMonthChange={setEndMonth}
        />

        {yearsError ? (
          <Alert variant="danger" className={styles.reportAlert}>
            <div>{yearsError}</div>
            <Button variant="outline-danger" size="sm" className="mt-2" onClick={() => setRetryKey((key) => key + 1)}>Try again</Button>
          </Alert>
        ) : isLoading ? (
          <div className={styles.loadingState} role="status">
            <Spinner animation="border" size="sm" />
            <span>Loading your {periodLabel} report…</span>
          </div>
        ) : error ? (
          <Alert variant="danger" className={styles.reportAlert}>
            <div>{error}</div>
            <Button variant="outline-danger" size="sm" className="mt-2" onClick={() => setRetryKey((key) => key + 1)}>Try again</Button>
          </Alert>
        ) : !report || report.transactionCount === 0 ? (
          <section className={styles.emptyState}>
            <span className={styles.emptyIcon}><Calendar3 size={27} /></span>
            <h2>No Transactions Recorded for {periodLabel}</h2>
            <p>Your category breakdown, cashflow trends, and savings insights will appear here once you log transactions for this period.</p>
            <Button onClick={openAddForPeriod}>Log a transaction for {periodLabel}</Button>
            {!isDefaultRange && (
              <Button variant="light" onClick={() => {
                setStartYear(currentYear);
                setStartMonth(0);
                setEndYear(currentYear);
                setEndMonth(11);
              }}>
                Return to {currentYear} report
              </Button>
            )}
          </section>
        ) : (
          <>
            <PeriodSummary
              report={report}
              periodLabel={periodLabel}
              previousPeriodLabel={previousPeriodLabel}
              expenseChange={expenseChange}
              formatCurrency={formatYearlyCurrency}
              formatCompactCurrency={formatCompactYearlyCurrency}
            />

            <section className={styles.metricsGrid}>
              <div className={styles.metricCard}>
                <div className={styles.metricHeading}>MONTHLY AVG <Calendar3 size={14} /></div>
                <strong>{formatCompactYearlyCurrency(report.expenseTotal / reportMonthCount)}/mo</strong>
                <small>
                  {report.monthly.reduce((peak, month) => month.expense > peak.expense ? month : peak, report.monthly[0]).name}
                  {' '}peak · {formatCompactYearlyCurrency(Math.max(...report.monthly.map((month) => month.expense)))}
                </small>
              </div>
              <div className={styles.metricCard}>
                <div className={styles.metricHeading}>BORROW / LEND <Tag size={14} /></div>
                <strong className={report.lentTotal - report.borrowedTotal >= 0 ? styles.positiveValue : styles.negativeValue}>
                  {report.lentTotal - report.borrowedTotal >= 0 ? '+' : '-'}
                  {formatCompactYearlyCurrency(Math.abs(report.lentTotal - report.borrowedTotal))}
                </strong>
                <small>Lent {formatCompactYearlyCurrency(report.lentTotal)} · Borr {formatCompactYearlyCurrency(report.borrowedTotal)}</small>
              </div>
            </section>

            <MonthlyCashflowChart
              report={report}
              periodLabel={periodLabel}
              selectedMonth={selectedMonth}
              setSelectedMonth={setSelectedMonth}
              topCategoryName={topCategory?.name || 'None'}
              formatCurrency={formatYearlyCurrency}
              formatCompactCurrency={formatCompactYearlyCurrency}
            />

            <CategoryBreakdown
              categories={report.incomeCategories}
              periodLabel={periodLabel}
              reportMonthCount={reportMonthCount}
              onOpenCategoryTransactions={openCategoryTransactions}
              formatCurrency={formatYearlyCurrency}
              formatCompactCurrency={formatCompactYearlyCurrency}
              type="income"
            />

            <CategoryBreakdown
              categories={report.categories}
              periodLabel={periodLabel}
              reportMonthCount={reportMonthCount}
              onOpenCategoryTransactions={openCategoryTransactions}
              formatCurrency={formatYearlyCurrency}
              formatCompactCurrency={formatCompactYearlyCurrency}
              type="spend"
            />
          </>
        )}
      </div>

      <Modal show={showExportModal} onHide={() => setShowExportModal(false)} centered>
        <Modal.Header className={styles.exportModalHeader}>
          <Modal.Title>{periodLabel} Master Summary</Modal.Title>
          <button type="button" className={styles.modalClose} onClick={() => setShowExportModal(false)} aria-label="Close export options">
            <XLg size={14} />
          </button>
        </Modal.Header>
        <Modal.Body className={styles.exportModalBody}>
          <pre>{report && [
            `Share Spend — ${periodLabel} Master Report`,
            `Total Income:    ${formatYearlyCurrency(report.incomeTotal)}`,
            `Total Expense:   ${formatYearlyCurrency(report.expenseTotal)}`,
            `Cash Spend:      ${formatYearlyCurrency(report.cashExpenseTotal)}`,
            `Credit Card:     ${formatYearlyCurrency(report.creditCardTotal)}`,
            `Other Spend:     ${formatYearlyCurrency(report.otherExpenseTotal)}`,
            `Net Saved:       ${formatYearlyCurrency(report.netSavings)}`,
            `Top Category:    ${topCategory ? `${topCategory.name} (${formatYearlyCurrency(topCategory.amount)})` : 'None'}`,
          ].join('\n')}</pre>
          <div className={styles.exportActions}>
            <Button variant="light" onClick={copySummary}><Clipboard size={14} />Copy Text</Button>
            <Button onClick={downloadCsv}><Download size={14} />Download CSV</Button>
          </div>
        </Modal.Body>
      </Modal>

      <CategoryDetailsModal
        show={Boolean(selectedCategory)}
        onHide={() => setSelectedCategory(null)}
        categoryName={selectedCategory?.name || ''}
        transactions={selectedCategoryTransactions}
        periodLabel={periodLabel}
        isIncome={selectedCategoryType === 'income'}
      />
    </main>
  );
}

export default YearlyMasterReport;
