import PropTypes from 'prop-types';

export const transactionPropType = PropTypes.shape({
  id: PropTypes.string,
  name: PropTypes.string,
  date: PropTypes.string,
  paymentMethodId: PropTypes.string,
  periodLabel: PropTypes.string,
  notes: PropTypes.string,
  amount: PropTypes.number,
  fullAmount: PropTypes.number,
  type: PropTypes.string,
});

export const categoryMetricPropType = PropTypes.shape({
  key: PropTypes.string,
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  type: PropTypes.oneOf(['spend', 'income']),
  name: PropTypes.string,
  icon: PropTypes.string,
  amount: PropTypes.number,
  count: PropTypes.number,
  transactions: PropTypes.arrayOf(transactionPropType),
  limit: PropTypes.shape({
    limit: PropTypes.number,
    amount: PropTypes.number,
  }),
});

export const categoryChangePropType = PropTypes.shape({
  key: PropTypes.string,
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  type: PropTypes.oneOf(['spend', 'income']),
  name: PropTypes.string,
  icon: PropTypes.string,
  firstAmount: PropTypes.number,
  secondAmount: PropTypes.number,
  change: PropTypes.number,
  firstCategory: categoryMetricPropType,
  secondCategory: categoryMetricPropType,
  limit: PropTypes.shape({
    limit: PropTypes.number,
    amount: PropTypes.number,
  }),
});

export const monthlyMetricsPropType = PropTypes.shape({
  periodLabel: PropTypes.string,
  transactionCount: PropTypes.number,
  incomeTotal: PropTypes.number,
  expenseTotal: PropTypes.number,
  netSaved: PropTypes.number,
  savingsRate: PropTypes.number,
  dailyBurn: PropTypes.number,
  weekendShare: PropTypes.number,
  categories: PropTypes.arrayOf(categoryMetricPropType),
  paymentBreakdown: PropTypes.shape({
    cash: PropTypes.number,
    upi: PropTypes.number,
    creditCard: PropTypes.number,
  }),
});

export const monthOptionPropType = PropTypes.shape({
  value: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
  label: PropTypes.string.isRequired,
});
