import { useState } from 'react';
import PropTypes from 'prop-types';
import { ArrowDownLeft, ChevronDown } from 'react-bootstrap-icons';
import CategoryDonut from './CategoryDonut';
import styles from '../../styles/YearlyReport.module.scss';

function IncomeCategoryBreakdown({ categories, periodLabel, formatCurrency, formatCompactCurrency }) {
  const [isOpen, setIsOpen] = useState(true);
  const totalIncome = categories.reduce((total, category) => total + category.amount, 0);

  return (
    <section className={styles.reportCard}>
      <button
        type="button"
        className={`${styles.sectionHeading} ${styles.accordionHeading}`}
        aria-expanded={isOpen}
        aria-controls="yearly-income-category-content"
        onClick={() => setIsOpen((open) => !open)}
      >
        <div>
          <h2>Income by Category</h2>
          <p>{periodLabel}</p>
        </div>
        <span className={styles.accordionHeadingActions}>
          <span className={styles.categoryCount}>{categories.length} categories</span>
          <ChevronDown className={isOpen ? styles.accordionIconOpen : styles.accordionIcon} size={16} />
        </span>
      </button>
      {isOpen && (
        <div className={styles.accordionBody} id="yearly-income-category-content">
          {categories.length ? (
            <>
              <CategoryDonut
                categories={categories}
                total={totalIncome}
                totalLabel="Total Income"
                ariaLabel="Income share by category"
                formatAmount={formatCompactCurrency}
              />
              <div className={styles.incomeCategoryList}>
                {categories.map((category) => (
                  <div className={styles.incomeCategoryRow} key={category.id}>
                    <span className={styles.incomeCategoryName}>
                      <span className={styles.incomeCategoryIcon}>
                        {category.categoryIcon || <ArrowDownLeft size={15} />}
                      </span>
                      <span>{category.name}<small>{category.count} transaction{category.count === 1 ? '' : 's'}</small></span>
                    </span>
                    <strong>{formatCurrency(category.amount)}</strong>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className={styles.noCategories}>No income transactions found for this period.</p>
          )}
        </div>
      )}
    </section>
  );
}

IncomeCategoryBreakdown.propTypes = {
  categories: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    categoryIcon: PropTypes.string,
    amount: PropTypes.number.isRequired,
    count: PropTypes.number.isRequired,
  })).isRequired,
  periodLabel: PropTypes.string.isRequired,
  formatCurrency: PropTypes.func.isRequired,
  formatCompactCurrency: PropTypes.func.isRequired,
};

export default IncomeCategoryBreakdown;
