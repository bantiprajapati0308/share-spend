export const buildMonthlyTotals = (transactions = []) => {
  const totals = {
    incomeTotal: 0,
    expenseTotal: 0,
    incomeCategories: new Map(),
    expenseCategories: new Map(),
  };

  transactions.forEach((transaction) => {
    if (transaction?.isCreditCardCompanion === true) return;

    const amount = Number(transaction?.amount);
    if (!Number.isFinite(amount) || amount <= 0) return;

    const isIncome = transaction.type === 'income';
    if (!isIncome && transaction.type !== 'spend') return;

    const categoryName = String(transaction.categoryName || transaction.category || 'Other').trim() || 'Other';
    const categoryId = String(transaction.categoryId || categoryName);
    const totalKey = isIncome ? 'incomeTotal' : 'expenseTotal';
    const categories = isIncome ? totals.incomeCategories : totals.expenseCategories;

    totals[totalKey] += amount;
    if (!categories.has(categoryId)) {
      categories.set(categoryId, { id: categoryId, name: categoryName, amount: 0, count: 0 });
    }

    const category = categories.get(categoryId);
    category.amount += amount;
    category.count += 1;
  });

  return {
    incomeTotal: totals.incomeTotal,
    expenseTotal: totals.expenseTotal,
    incomeCategories: [...totals.incomeCategories.values()].sort((a, b) => b.amount - a.amount),
    expenseCategories: [...totals.expenseCategories.values()].sort((a, b) => b.amount - a.amount),
  };
};
