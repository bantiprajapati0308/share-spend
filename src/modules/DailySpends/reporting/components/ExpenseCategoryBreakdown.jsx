import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronDown, ChevronRight, Tag } from 'react-bootstrap-icons';
import CategoryDonut from './CategoryDonut';
import styles from '../../styles/YearlyReport.module.scss';

const CATEGORY_COLORS = ['#4F46E5', '#16A34A', '#EC4899', '#0EA5E9', '#8B5CF6', '#F59E0B', '#14B8A6', '#F97316'];

function ExpenseCategoryBreakdown({
  categories,
  periodLabel,
  reportMonthCount,
  onOpenCategoryTransactions,
  formatCurrency,
  formatCompactCurrency,
}) {
  const [isOpen, setIsOpen] = useState(true);
  const [categorySort, setCategorySort] = useState('amount');
  const [expandedCategoryId, setExpandedCategoryId] = useState(null);
  const sortedCategories = useMemo(() => [...categories].sort((a, b) => (
    categorySort === 'amount' ? b.amount - a.amount : b.count - a.count
  )), [categories, categorySort]);
  const totalSpend = categories.reduce((total, category) => total + category.amount, 0);

  return (
    <section className={styles.reportCard}>
      <button
        type="button"
        className={`${styles.sectionHeading} ${styles.accordionHeading}`}
        aria-expanded={isOpen}
        aria-controls="yearly-expense-category-content"
        onClick={() => setIsOpen((open) => !open)}
      >
        <div>
          <h2>Expenses by Category</h2>
          <p>Tap a category to inspect its largest transactions</p>
        </div>
        <span className={styles.accordionHeadingActions}>
          <span className={styles.categoryCount}>{categories.length} categories</span>
          <ChevronDown className={isOpen ? styles.accordionIconOpen : styles.accordionIcon} size={16} />
        </span>
      </button>

      {isOpen && (
        <div className={styles.accordionBody} id="yearly-expense-category-content">
          {categories.length > 0 && (
            <CategoryDonut
              categories={categories}
              total={totalSpend}
              totalLabel="Total Spend"
              ariaLabel="Expense share by category"
              formatAmount={formatCompactCurrency}
              onCategorySelect={(category) => setExpandedCategoryId(category.id)}
            />
          )}

          <div className={styles.categoryListHeading}>
            <span>{periodLabel} expense breakdown</span>
            <div className={styles.chartToggle} role="group" aria-label="Sort categories">
              <button type="button" className={categorySort === 'amount' ? styles.toggleActive : ''} onClick={() => setCategorySort('amount')}>Highest ₹</button>
              <button type="button" className={categorySort === 'count' ? styles.toggleActive : ''} onClick={() => setCategorySort('count')}>Most Txns</button>
            </div>
          </div>

          <div className={styles.categoryList}>
            {sortedCategories.map((category) => {
              const colorIndex = categories.findIndex((entry) => entry.id === category.id);
              const color = CATEGORY_COLORS[colorIndex % CATEGORY_COLORS.length];
              const percent = totalSpend > 0 ? (category.amount / totalSpend) * 100 : 0;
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
                        {category.categoryIcon || <Tag size={16} />}
                      </span>
                      <span className={styles.categoryNameBlock}>
                        <span className={styles.categoryName}>{category.name}</span>
                        <small>{category.count} txns · {percent.toFixed(1)}% of period spend</small>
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
                      <strong className={styles.topTransactionsHeading}>Top 3 largest expenses ({periodLabel})</strong>
                      {category.topTransactions.map((transaction) => (
                        <div className={styles.topTransaction} key={transaction.id}>
                          <span className={styles.topTransactionCopy}>
                            <strong>{transaction.name}</strong>
                            <small>{transaction.date} · {transaction.paymentMethod}</small>
                          </span>
                          <strong>{formatCurrency(transaction.amount)}</strong>
                        </div>
                      ))}
                      <button type="button" className={styles.viewAllButton} onClick={() => onOpenCategoryTransactions(category)}>
                        View all {category.name} expenses <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
            {categories.length === 0 && <p className={styles.noCategories}>No expense categories found for this period.</p>}
          </div>
        </div>
      )}
    </section>
  );
}

ExpenseCategoryBreakdown.propTypes = {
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
};

export default ExpenseCategoryBreakdown;
