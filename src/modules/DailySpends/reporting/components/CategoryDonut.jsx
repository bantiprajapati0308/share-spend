import PropTypes from 'prop-types';
import styles from '../../styles/YearlyReport.module.scss';

const CATEGORY_COLORS = ['#4F46E5', '#16A34A', '#EC4899', '#0EA5E9', '#8B5CF6', '#F59E0B', '#14B8A6', '#F97316'];
const DONUT_RADIUS = 44;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

function CategoryDonut({ categories, total, totalLabel, ariaLabel, formatAmount, onCategorySelect }) {
  return (
    <div className={styles.categorySummary}>
      <div className={styles.donutWrap}>
        <svg viewBox="0 0 120 120" role="img" aria-label={ariaLabel}>
          <circle cx="60" cy="60" r={DONUT_RADIUS} className={styles.donutTrack} />
          <g transform="rotate(-90 60 60)">
            {categories.map((category, index) => {
              const share = total > 0 ? category.amount / total : 0;
              const dashLength = share * DONUT_CIRCUMFERENCE;
              const offset = categories
                .slice(0, index)
                .reduce((sum, previous) => sum + previous.amount, 0) / (total || 1) * DONUT_CIRCUMFERENCE;
              return (
                <circle
                  key={category.id}
                  cx="60"
                  cy="60"
                  r={DONUT_RADIUS}
                  className={styles.donutSlice}
                  stroke={CATEGORY_COLORS[index % CATEGORY_COLORS.length]}
                  strokeDasharray={`${dashLength} ${DONUT_CIRCUMFERENCE}`}
                  strokeDashoffset={-offset}
                />
              );
            })}
          </g>
        </svg>
        <span className={styles.donutLabel}>
          <small>{totalLabel}</small>
          <strong>{formatAmount(total)}</strong>
        </span>
      </div>
      <div className={styles.donutLegend}>
        {categories.slice(0, 4).map((category, index) => {
          const item = (
            <>
              <span>
                <i style={{ backgroundColor: CATEGORY_COLORS[index % CATEGORY_COLORS.length] }} />
                {category.categoryIcon && <span className={styles.donutCategoryIcon}>{category.categoryIcon}</span>}
                {category.name}
              </span>
              <strong>{Math.round((category.amount / (total || 1)) * 100)}%</strong>
            </>
          );
          return onCategorySelect ? (
            <button type="button" key={category.id} onClick={() => onCategorySelect(category)}>
              {item}
            </button>
          ) : (
            <div className={styles.donutLegendItem} key={category.id}>{item}</div>
          );
        })}
      </div>
    </div>
  );
}

CategoryDonut.propTypes = {
  categories: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    categoryIcon: PropTypes.string,
    amount: PropTypes.number.isRequired,
  })).isRequired,
  total: PropTypes.number.isRequired,
  totalLabel: PropTypes.string.isRequired,
  ariaLabel: PropTypes.string.isRequired,
  formatAmount: PropTypes.func.isRequired,
  onCategorySelect: PropTypes.func,
};

CategoryDonut.defaultProps = {
  onCategorySelect: null,
};

export default CategoryDonut;
