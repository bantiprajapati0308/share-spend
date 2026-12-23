const pad = (value) => String(value).padStart(2, '0');

export const getMonthPeriodKey = ({ year, month }) => year * 12 + month;

export const getMonthPeriodFromKey = (key) => ({
  year: Math.floor(key / 12),
  month: key % 12,
});

export const getMonthDateRange = ({ year, month }) => ({
  startDate: `${year}-${pad(month + 1)}-01`,
  endDate: `${year}-${pad(month + 1)}-${pad(new Date(year, month + 1, 0).getDate())}`,
});

export const getMonthLabel = ({ year, month }, options = { month: 'long', year: 'numeric' }) =>
  new Intl.DateTimeFormat('en', { ...options, timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, month, 1))
  );

export const getNetPositionLabel = (netSaved) => {
  if (netSaved < 0) return 'Overspend';
  if (netSaved > 0) return 'Saved';
  return 'Break-even';
};

export const getThreeMonthBaseline = (period) => {
  const endKey = getMonthPeriodKey(period);
  return [endKey - 3, endKey - 2, endKey - 1].map(getMonthPeriodFromKey);
};

const getDateParts = (value) => {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;

  return {
    year: Number(match[1]),
    month: Number(match[2]) - 1,
    day: Number(match[3]),
  };
};

const isCreditCardCompanion = (transaction) =>
  transaction.isCreditCardCompanion === true ||
  transaction.isCreditCardCompanion === 'true' ||
  Boolean(transaction.creditCardSpendId);

const getLimitForCategory = (limits, category, period) => {
  const { startDate, endDate } = getMonthDateRange(period);
  return limits.find((limit) => {
    const sameCategory =
      String(limit.category || '').toLocaleLowerCase() ===
      String(category.name || '').toLocaleLowerCase();
    const sameType = !limit.type || limit.type === category.type;
    return (
      sameCategory &&
      sameType &&
      String(limit.startDate || '') <= startDate &&
      String(limit.endDate || '') >= endDate
    );
  }) || null;
};

export const buildMonthMetrics = (
  transactions,
  period,
  { dayCutoff = null, limits = [] } = {}
) => {
  const daysInMonth = new Date(period.year, period.month + 1, 0).getDate();
  const activeDays = Math.min(dayCutoff || daysInMonth, daysInMonth);
  const categoriesByKey = new Map();
  const paymentBreakdown = { cash: 0, upi: 0, creditCard: 0 };
  let incomeTotal = 0;
  let expenseTotal = 0;
  let weekendExpense = 0;
  let transactionCount = 0;
  const includedTransactions = [];

  transactions.forEach((transaction) => {
    if (isCreditCardCompanion(transaction)) return;

    const dateParts = getDateParts(transaction.date);
    if (
      !dateParts ||
      dateParts.year !== period.year ||
      dateParts.month !== period.month ||
      (dayCutoff && dateParts.day > dayCutoff)
    ) {
      return;
    }

    const type = transaction.type === 'income' ? 'income' : transaction.type === 'spend' ? 'spend' : null;
    const fullAmount = Number(transaction.amount);
    if (!type || !Number.isFinite(fullAmount) || fullAmount < 0) return;

    const amount = fullAmount;
    const categoryName = transaction.categoryName || 'Uncategorized';
    const categoryIcon = transaction.categoryIcon || '';
    const categoryKey = `${type}:${transaction.categoryId || categoryName}`;
    const periodLabel = getMonthLabel(period, { month: 'short', year: 'numeric' });
    const reportTransaction = {
      ...transaction,
      amount,
      fullAmount,
      periodLabel,
    };

    transactionCount += 1;
    includedTransactions.push(reportTransaction);
    if (type === 'income') {
      incomeTotal += amount;
    } else {
      expenseTotal += amount;
      const weekday = new Date(dateParts.year, dateParts.month, dateParts.day).getDay();
      if (weekday === 0 || weekday === 6) weekendExpense += amount;

      const method = String(transaction.paymentMethodId || '')
        .toLowerCase()
        .replace(/[\s-]+/g, '_');
      if (method === 'cash') paymentBreakdown.cash += amount;
      else if (method === 'upi') paymentBreakdown.upi += amount;
      else if (method === 'credit_card') paymentBreakdown.creditCard += amount;
    }

    const existing = categoriesByKey.get(categoryKey) || {
      key: categoryKey,
      id: transaction.categoryId || categoryName,
      type,
      name: categoryName,
      icon: categoryIcon,
      amount: 0,
      count: 0,
      transactions: [],
    };
    existing.amount += amount;
    existing.count += 1;
    existing.transactions.push(reportTransaction);
    categoriesByKey.set(categoryKey, existing);
  });

  const categories = [...categoriesByKey.values()]
    .map((category) => ({
      ...category,
      limit: category.type === 'spend' ? getLimitForCategory(limits, category, period) : null,
    }))
    .sort((left, right) => right.amount - left.amount);
  const netSaved = incomeTotal - expenseTotal;

  return {
    period,
    periodLabel: getMonthLabel(period, { month: 'long', year: 'numeric' }),
    daysInMonth,
    activeDays,
    transactionCount,
    transactions: includedTransactions,
    categories,
    incomeTotal,
    expenseTotal,
    netSaved,
    savingsRate: incomeTotal > 0 ? (netSaved / incomeTotal) * 100 : 0,
    dailyBurn: expenseTotal / Math.max(activeDays, 1),
    weekendShare: expenseTotal > 0 ? (weekendExpense / expenseTotal) * 100 : 0,
    paymentBreakdown,
  };
};

export const averageMonthMetrics = (metrics) => {
  if (!metrics.length) return null;
  const divisor = metrics.length;
  const average = (selector) =>
    metrics.reduce((total, item) => total + selector(item), 0) / divisor;
  const categoriesByKey = new Map();

  metrics.forEach((month) => {
    month.categories.forEach((category) => {
      const existing = categoriesByKey.get(category.key) || {
        ...category,
        amount: 0,
        count: 0,
        transactions: [],
      };
      existing.amount += category.amount;
      existing.count += category.count;
      existing.transactions.push(...category.transactions);
      categoriesByKey.set(category.key, existing);
    });
  });

  const categories = [...categoriesByKey.values()]
    .map((category) => ({
      ...category,
      amount: category.amount / divisor,
      count: category.count / divisor,
      limit: null,
    }))
    .sort((left, right) => right.amount - left.amount);
  const incomeTotal = average((item) => item.incomeTotal);
  const expenseTotal = average((item) => item.expenseTotal);

  return {
    period: null,
    periodLabel: '3-Month Rolling Average',
    daysInMonth: average((item) => item.daysInMonth),
    activeDays: average((item) => item.activeDays),
    transactionCount: average((item) => item.transactionCount),
    transactions: metrics.flatMap((item) => item.transactions),
    categories,
    incomeTotal,
    expenseTotal,
    netSaved: incomeTotal - expenseTotal,
    savingsRate: average((item) => item.savingsRate),
    dailyBurn: average((item) => item.dailyBurn),
    weekendShare: average((item) => item.weekendShare),
    paymentBreakdown: {
      cash: average((item) => item.paymentBreakdown.cash),
      upi: average((item) => item.paymentBreakdown.upi),
      creditCard: average((item) => item.paymentBreakdown.creditCard),
    },
  };
};
