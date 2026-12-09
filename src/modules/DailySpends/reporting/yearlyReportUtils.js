export const REPORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const formatDate = (year, month, day) => (
    `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
);

const getMonthEndDay = (year, month) => new Date(year, month + 1, 0).getDate();

export const getReportDateRange = (startYear, startMonth, endYear, endMonth) => ({
    startDate: formatDate(Number(startYear), Number(startMonth), 1),
    endDate: formatDate(Number(endYear), Number(endMonth), getMonthEndDay(Number(endYear), Number(endMonth))),
});

export const getPreviousReportDateRange = (startYear, startMonth, endYear, endMonth) => {
    const monthCount = getReportMonthCount(startYear, startMonth, endYear, endMonth);
    const previousEndIndex = Number(startYear) * 12 + Number(startMonth) - 1;
    const previousStartIndex = previousEndIndex - monthCount + 1;
    const previousStartYear = Math.floor(previousStartIndex / 12);
    const previousStartMonth = previousStartIndex % 12;
    const previousEndYear = Math.floor(previousEndIndex / 12);
    const previousEndMonth = previousEndIndex % 12;

    return getReportDateRange(previousStartYear, previousStartMonth, previousEndYear, previousEndMonth);
};

export const getReportMonthCount = (startYear, startMonth, endYear, endMonth) => (
    (Number(endYear) - Number(startYear)) * 12 + Number(endMonth) - Number(startMonth) + 1
);

const formatMonthYear = (year, month) => `${REPORT_MONTHS[Number(month)]} ${year}`;

export const getReportPeriodLabel = (startYear, startMonth, endYear, endMonth) => (
    `${formatMonthYear(startYear, startMonth)} – ${formatMonthYear(endYear, endMonth)}`
);

export const formatYearlyCurrency = (value) => new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
}).format(Number(value) || 0);

export const formatCompactYearlyCurrency = (value) => {
    const amount = Number(value) || 0;
    const absolute = Math.abs(amount);
    const sign = amount < 0 ? '-' : '';
    if (absolute >= 100000) return `${sign}₹${(absolute / 100000).toFixed(2)}L`;
    if (absolute >= 1000) return `${sign}₹${(absolute / 1000).toFixed(1)}k`;
    return `${sign}₹${absolute.toFixed(0)}`;
};

const getDateParts = (value) => {
    if (typeof value !== 'string') return null;
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    return { year: Number(match[1]), month: Number(match[2]) - 1, day: Number(match[3]) };
};

const getPaymentMethodLabel = (transaction) => {
    if (transaction.paymentMethodId === 'credit_card') return 'Credit Card';
    const method = String(transaction.paymentMethodId || '').replaceAll('_', ' ').trim();
    if (!method) return 'Not specified';
    if (/upi|online banking|online pay/i.test(method)) return 'UPI';
    return method.replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const getCategoryName = (transaction) => (
    String(transaction.categoryName || transaction.category || 'Other').trim() || 'Other'
);

const createTopTransaction = (transaction, categoryId, categoryName, date, categoryCount) => ({
    id: String(transaction.id || `${categoryId}-${date.year}-${date.month}-${date.day}-${categoryCount}`),
    name: transaction.name || categoryName,
    amount: Number(transaction.amount),
    date: new Date(date.year, date.month, date.day).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
    }),
    paymentMethod: getPaymentMethodLabel(transaction),
});

export const buildYearlyReportData = (transactions = [], startDate, endDate) => {
    const start = getDateParts(startDate);
    const end = getDateParts(endDate);
    if (!start || !end) throw new Error('A valid start and end date are required to build the report.');

    const startMonthIndex = start.year * 12 + start.month;
    const endMonthIndex = end.year * 12 + end.month;
    const monthCount = endMonthIndex - startMonthIndex + 1;
    if (monthCount < 1) throw new Error('The report end date must not be before its start date.');

    const monthly = Array.from({ length: monthCount }, (_, index) => {
        const monthIndex = startMonthIndex + index;
        const year = Math.floor(monthIndex / 12);
        const month = monthIndex % 12;
        return {
            name: REPORT_MONTHS[month],
            year,
            income: 0,
            expense: 0,
            categories: {},
        };
    });
    const categories = new Map();
    const incomeCategories = new Map();
    let incomeTotal = 0;
    let expenseTotal = 0;
    let cashExpenseTotal = 0;
    let creditCardTotal = 0;
    let otherExpenseTotal = 0;
    let lentTotal = 0;
    let borrowedTotal = 0;
    let transactionCount = 0;

    transactions.forEach((transaction) => {
        if (transaction?.isCreditCardCompanion === true) return;
        const date = getDateParts(transaction?.date);
        if (!date || date.month < 0 || date.month > 11) return;
        const dateKey = formatDate(date.year, date.month, date.day);
        if (dateKey < startDate || dateKey > endDate) return;
        transactionCount += 1;

        const amount = Number(transaction?.amount);
        if (!Number.isFinite(amount) || amount <= 0) return;

        const monthIndex = date.year * 12 + date.month - startMonthIndex;
        const month = monthly[monthIndex];
        const categoryName = getCategoryName(transaction);
        const categoryId = String(transaction.categoryId || categoryName);
        const categoryLower = `${transaction.categoryId || ''} ${categoryName}`.toLowerCase();

        if (transaction.type === 'income') {
            incomeTotal += amount;
            month.income += amount;
            if (categoryLower.includes('borrowed') && !categoryLower.includes('pay')) borrowedTotal += amount;
            if (!incomeCategories.has(categoryId)) {
                incomeCategories.set(categoryId, {
                    id: categoryId,
                    name: categoryName,
                    categoryIcon: transaction.categoryIcon || '',
                    amount: 0,
                    count: 0,
                    topTransactions: [],
                });
            }
            const incomeCategory = incomeCategories.get(categoryId);
            if (!incomeCategory.categoryIcon && transaction.categoryIcon) {
                incomeCategory.categoryIcon = transaction.categoryIcon;
            }
            incomeCategory.amount += amount;
            incomeCategory.count += 1;
            incomeCategory.topTransactions.push(
                createTopTransaction(transaction, categoryId, categoryName, date, incomeCategory.count)
            );
            return;
        }

        if (transaction.type !== 'spend') return;
        expenseTotal += amount;
        month.expense += amount;
        if (transaction.paymentMethodId === 'credit_card') {
            creditCardTotal += amount;
        } else if (transaction.paymentMethodId === 'cash') {
            cashExpenseTotal += amount;
        } else {
            otherExpenseTotal += amount;
        }
        if (categoryLower.includes('lent')) lentTotal += amount;

        if (!categories.has(categoryId)) {
            categories.set(categoryId, {
                id: categoryId,
                name: categoryName,
                categoryIcon: transaction.categoryIcon || '',
                amount: 0,
                count: 0,
                topTransactions: [],
                monthlyAmounts: Array(monthCount).fill(0),
            });
        }
        const category = categories.get(categoryId);
        if (!category.categoryIcon && transaction.categoryIcon) {
            category.categoryIcon = transaction.categoryIcon;
        }
        category.amount += amount;
        category.count += 1;
        category.monthlyAmounts[monthIndex] += amount;
        category.topTransactions.push(
            createTopTransaction(transaction, categoryId, categoryName, date, category.count)
        );
        month.categories[categoryId] = (month.categories[categoryId] || 0) + amount;
    });

    const categoryList = [...categories.values()]
        .map((category) => ({
            ...category,
            topTransactions: category.topTransactions.sort((a, b) => b.amount - a.amount).slice(0, 3),
        }))
        .sort((a, b) => b.amount - a.amount);

    return {
        startDate,
        endDate,
        incomeTotal,
        expenseTotal,
        netSavings: incomeTotal - expenseTotal,
        creditCardTotal,
        cashExpenseTotal,
        otherExpenseTotal,
        lentTotal,
        borrowedTotal,
        monthly: monthly.map((month) => {
            const topCategoryId = Object.entries(month.categories).sort((a, b) => b[1] - a[1])[0]?.[0];
            return {
                ...month,
                topCategory: categoryList.find((category) => category.id === topCategoryId)?.name || 'No expenses',
            };
        }),
        categories: categoryList,
        incomeCategories: [...incomeCategories.values()]
            .map((category) => ({
                ...category,
                topTransactions: category.topTransactions.sort((a, b) => b.amount - a.amount).slice(0, 3),
            }))
            .sort((a, b) => b.amount - a.amount),
        transactionCount,
    };
};
