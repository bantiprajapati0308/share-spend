import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { ArrowDownLeft, ChevronDown, ChevronRight, Tag } from 'react-bootstrap-icons';
import CategoryDonut from './CategoryDonut';
import styles from '../../styles/YearlyReport.module.scss';

const CATEGORY_COLORS = {
  income: ['#16A34A', '#0EA5E9', '#14B8A6', '#8B5CF6', '#F59E0B', '#EC4899', '#4F46E5', '#F97316'],
  spend: ['#4F46E5', '#16A34A', '#EC4899', '#0EA5E9', '#8B5CF6', '#F59E0B', '#14B8A6', '#F97316'],
};

function CategoryBreakdown({
  categories,
  periodLabel,
  reportMonthCount,
  onOpenCategoryTransactions,
  formatCurrency,
  formatCompactCurrency,
  type,
}) {
  const isIncome = type === 'income';
  const categoryLabel = isIncome ? 'income' : 'expense';
  const categoryHeading = isIncome ? 'Income by Category' : 'Expenses by Category';
  const totalLabel = isIncome ? 'Total Income' : 'Total Spend';
  const totalAmount = categories.reduce((total, category) => total + category.amount, 0);
  const contentId = isIncome ? 'yearly-income-category-content' : 'yearly-expense-category-content';
  const [isOpen, setIsOpen] = useState(true);
  const [categorySort, setCategorySort] = useState('amount');
  const [expandedCategoryId, setExpandedCategoryId] = useState(null);
  const sortedCategories = useMemo(() => [...categories].sort((a, b) => (
    categorySort === 'amount' ? b.amount - a.amount : b.count - a.count
  )), [categories, categorySort]);

  return (
    <section className={styles.reportCard}>
      <button
        type="button"
        className={`${styles.sectionHeading} ${styles.accordionHeading}`}
        aria-expanded={isOpen}
        aria-controls={contentId}
        onClick={() => setIsOpen((open) => !open)}
      >
        <div>
          <h2>{categoryHeading}</h2>
          <p>Tap a category to inspect its largest transactions</p>
        </div>
        <span className={styles.accordionHeadingActions}>
          <span className={styles.categoryCount}>{categories.length} categories</span>
          <ChevronDown className={isOpen ? styles.accordionIconOpen : styles.accordionIcon} size={16} />
        </span>
      </button>

      {isOpen && (
        <div className={styles.accordionBody} id={contentId}>
          {categories.length > 0 && (
            <CategoryDonut
              categories={categories}
              total={totalAmount}
              totalLabel={totalLabel}
              ariaLabel={`${categoryLabel === 'income' ? 'Income' : 'Expense'} share by category`}
              formatAmount={formatCompactCurrency}
              onCategorySelect={(category) => setExpandedCategoryId(category.id)}
            />
          )}

          <div className={styles.categoryListHeading}>
            <span>{periodLabel} {isIncome ? 'income' : 'expense'} breakdown</span>
            <div className={styles.chartToggle} role="group" aria-label={`Sort ${categoryLabel} categories`}>
              <button type="button" className={categorySort === 'amount' ? styles.toggleActive : ''} onClick={() => setCategorySort('amount')}>Highest ₹</button>
              <button type="button" className={categorySort === 'count' ? styles.toggleActive : ''} onClick={() => setCategorySort('count')}>Most Txns</button>
            </div>
          </div>

          <div className={styles.categoryList}>
            {sortedCategories.map((category) => {
              const colorIndex = categories.findIndex((entry) => entry.id === category.id);
              const color = CATEGORY_COLORS[type][colorIndex % CATEGORY_COLORS[type].length];
              const percent = totalAmount > 0 ? (category.amount / totalAmount) * 100 : 0;
              const expanded = expandedCategoryId === category.id;
              return (
                <article className={`${styles.categoryCard} ${expanded ? styles.categoryCardExpanded : ''}`} key={category.id}>
                  <button
                    type="button"
                    className={styles.categorySummaryButton}
                    onClick={() => setExpandedCategoryId((current) => current === category.id ? null : category.id)}
                    aria-expanded={expanded}
                  >
                    <span className={styles.categoryIdentity}>
                      <span className={styles.categoryIcon} style={{ color, backgroundColor: `${color}15` }}>
                        {category.categoryIcon || (isIncome ? <ArrowDownLeft size={15} /> : <Tag size={16} />)}
                      </span>
                      <span className={styles.categoryNameBlock}>
                        <span className={styles.categoryName}>{category.name}</span>
                        <small>{category.count} txns · {percent.toFixed(1)}% of period {isIncome ? 'income' : 'spend'}</small>
                      </span>
                    </span>
                    <span className={styles.categoryAmounts}>
                      <strong>{formatCurrency(category.amount)}</strong>
                      <small>~{formatCompactCurrency(category.amount / reportMonthCount)}/mo</small>
                    </span>
                    <ChevronDown className={expanded ? styles.categoryChevronExpanded : styles.categoryChevron} size={16} />
                  </button>
                  <div className={styles.categoryProgress}>
                    <span style={{ width: `${percent}%`, backgroundColor: color }} />
                  </div>
                  {expanded && (
                    <div className={styles.topTransactions}>
                      <strong className={styles.topTransactionsHeading}>
                        Top 3 largest {isIncome ? 'income transactions' : 'expenses'} ({periodLabel})
                      </strong>
                      {category.topTransactions.map((transaction) => (
                        <div className={styles.topTransaction} key={transaction.id}>
                          <span className={styles.topTransactionCopy}>
                            <strong>{transaction.name}</strong>
                            <small>{transaction.date} · {transaction.paymentMethod}</small>
                          </span>
                          <strong>{formatCurrency(transaction.amount)}</strong>
                        </div>
                      ))}
                      <button
                        type="button"
                        className={styles.viewAllButton}
                        onClick={() => onOpenCategoryTransactions(category, type)}
                      >
                        View all {category.name} {isIncome ? 'income' : 'expenses'} <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
            {categories.length === 0 && (
              <p className={styles.noCategories}>
                No {isIncome ? 'income' : 'expense'} categories found for this period.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

CategoryBreakdown.propTypes = {
  categories: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    categoryIcon: PropTypes.string,
    amount: PropTypes.number.isRequired,
    count: PropTypes.number.isRequired,
    topTransactions: PropTypes.arrayOf(PropTypes.shape({
      id: PropTypes.string.isRequired,
      name: PropTypes.string.isRequired,
      amount: PropTypes.number.isRequired,
      date: PropTypes.string.isRequired,
      paymentMethod: PropTypes.string.isRequired,
    })).isRequired,
  })).isRequired,
  periodLabel: PropTypes.string.isRequired,
  reportMonthCount: PropTypes.number.isRequired,
  onOpenCategoryTransactions: PropTypes.func.isRequired,
  formatCurrency: PropTypes.func.isRequired,
  formatCompactCurrency: PropTypes.func.isRequired,
  type: PropTypes.oneOf(['income', 'spend']).isRequired,
};

export default CategoryBreakdown;
