import { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ChevronRight, InfoCircle } from 'react-bootstrap-icons';
import PropTypes from 'prop-types';
import { OverlayTrigger, Tooltip } from 'react-bootstrap';
import { formatYearlyCurrency } from '../../yearlyReportUtils';
import TransactionTypeSelector from '../../../components/common/TransactionTypeSelector';
import styles from '../../MonthlyComparison.module.scss';
import { categoryChangePropType } from './propTypes';

const CATEGORY_TYPE_OPTIONS = [
  { value: 'spend', label: 'Expenses' },
  { value: 'income', label: 'Income' },
];

const filters = [
  { value: 'all', label: 'All categories' },
  { value: 'increased', label: 'Increased' },
  { value: 'saved', label: 'Saved more' },
];

function CategoryComparisonSection({
  categories,
  categoryType,
  onCategoryTypeChange,
  baselineLabel,
  currentLabel,
  onCategoryClick,
}) {
  const [filter, setFilter] = useState('all');
  const filteredCategories = categories.filter((category) => {
    if (categoryType !== 'spend') return true;
    if (filter === 'increased') return category.change > 0;
    if (filter === 'saved') return category.change < 0;
    return true;
  });
  const maxAmount = Math.max(
    1,
    ...filteredCategories.flatMap((category) => [category.firstAmount, category.secondAmount])
  );

  return (
    <section className={styles.categorySection} aria-labelledby="category-comparison-heading">
      <div className={styles.categoryHeader}>
        <div>
          <div className={styles.categorySectionTitle}>
            <h2 id="category-comparison-heading">Category Segregation</h2>
            <OverlayTrigger
              placement="top"
              trigger={['hover', 'focus', 'click']}
              overlay={(
                <Tooltip id="monthly-category-segregation-tooltip">
                  Compare expense or income totals by category across the selected months. Select a category to view its transactions.
                </Tooltip>
              )}
            >
              <button
                type="button"
                className={styles.categoryInfoButton}
                aria-label="About category segregation"
              >
                <InfoCircle size={15} />
              </button>
            </OverlayTrigger>
          </div>
        </div>
        <TransactionTypeSelector
          value={categoryType}
          onChange={onCategoryTypeChange}
          options={CATEGORY_TYPE_OPTIONS}
        />
      </div>

      {categoryType === 'spend' && (
        <div className={styles.categoryFilters} role="group" aria-label="Filter expense categories">
          {filters.map((item) => (
            <button
              type="button"
              key={item.value}
              className={filter === item.value ? styles.filterActive : ''}
              onClick={() => setFilter(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {filteredCategories.length > 0 && (
        <div className={styles.categoryCardList}>
          {filteredCategories.map((category) => {
            const isIncrease = category.change > 0;
            const isDecrease = category.change < 0;
            const changeClass = isIncrease
              ? styles.categoryChangeIncrease
              : isDecrease
                ? styles.categoryChangeDecrease
                : styles.categoryChangeNeutral;
            const limitValue = Number(category.limit?.limit ?? category.limit?.amount);
            const hasLimit = Number.isFinite(limitValue) && limitValue > 0;
            const limitDelta = hasLimit ? category.secondAmount - limitValue : 0;

            return (
              <button
                type="button"
                className={styles.categoryCard}
                key={category.key}
                onClick={() => onCategoryClick(category)}
              >
                <div className={styles.categoryCardTop}>
                  <span className={styles.categoryIdentity}>
                    <span className={styles.categoryIcon}>{category.icon || '•'}</span>
                    <strong>{category.name}</strong>
                    {categoryType === 'spend' && hasLimit && (
                      <small className={limitDelta > 0 ? styles.overBudgetBadge : styles.withinBudgetBadge}>
                        {limitDelta > 0 ? 'Over ' : 'Under '}
                        {formatYearlyCurrency(Math.abs(limitDelta))}
                      </small>
                    )}
                  </span>
                  <span className={`${styles.categoryChange} ${changeClass}`}>
                    {isIncrease ? <ArrowUpRight size={14} /> : isDecrease ? <ArrowDownRight size={14} /> : null}
                    {category.change > 0 ? '+' : category.change < 0 ? '−' : ''}
                    {formatYearlyCurrency(Math.abs(category.change))}
                  </span>
                </div>
                <div className={styles.categoryValues}>
                  <span>{baselineLabel}: <strong>{formatYearlyCurrency(category.firstAmount)}</strong></span>
                  <span>{currentLabel}: <strong>{formatYearlyCurrency(category.secondAmount)}</strong></span>
                </div>
                <div className={styles.categoryBars} aria-hidden="true">
                  <span
                    className={styles.baselineBar}
                    style={{ width: `${(category.firstAmount / maxAmount) * 100}%` }}
                  />
                  <span
                    className={styles.currentBar}
                    style={{ width: `${(category.secondAmount / maxAmount) * 100}%` }}
                  />
                </div>
                <span className={styles.categoryOpenHint}>Details <ChevronRight size={14} /></span>
              </button>
            );
          })}
        </div>
      )}

      {filteredCategories.length === 0 && (
        <div className={styles.categoryEmptyState}>
          <strong>No categories match this view</strong>
          <span>Try another filter or choose a different comparison period.</span>
        </div>
      )}
    </section>
  );
}

CategoryComparisonSection.propTypes = {
  categories: PropTypes.arrayOf(categoryChangePropType).isRequired,
  categoryType: PropTypes.oneOf(['spend', 'income']).isRequired,
  onCategoryTypeChange: PropTypes.func.isRequired,
  baselineLabel: PropTypes.string.isRequired,
  currentLabel: PropTypes.string.isRequired,
  onCategoryClick: PropTypes.func.isRequired,
};

export default CategoryComparisonSection;
