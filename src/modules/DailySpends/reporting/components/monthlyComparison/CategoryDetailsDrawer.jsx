import PropTypes from 'prop-types';
import { Offcanvas, Tab, Tabs } from 'react-bootstrap';
import { formatYearlyCurrency } from '../../yearlyReportUtils';
import styles from '../../MonthlyComparison.module.scss';
import { categoryChangePropType, transactionPropType } from './propTypes';

const formatDate = (value) => {
  const date = String(value || '').slice(0, 10);
  return date || 'Date unavailable';
};

const formatPaymentMethod = (value) => {
  if (!value) return 'Payment method not recorded';
  return String(value).replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
};

function TransactionList({ transactions = [], emptyMessage }) {
  if (!transactions.length) {
    return <p className={styles.drawerEmpty}>{emptyMessage}</p>;
  }

  return (
    <div className={styles.transactionList}>
      {transactions
        .slice()
        .sort((left, right) => String(right.date || '').localeCompare(String(left.date || '')))
        .map((transaction, index) => {
          const transactionKey = transaction.id || `${transaction.name}-${transaction.date}-${index}`;

          return (
            <article className={styles.transactionItem} key={transactionKey}>
              <div className={styles.transactionMain}>
                <strong>{transaction.name || 'Untitled transaction'}</strong>
                <span>{formatDate(transaction.date)} · {formatPaymentMethod(transaction.paymentMethodId)}</span>
                {transaction.periodLabel && <small>{transaction.periodLabel}</small>}
                {transaction.notes && <p>{transaction.notes}</p>}
              </div>
              <strong className={styles.transactionAmount}>
                {formatYearlyCurrency(transaction.amount)}
              </strong>
            </article>
          );
        })}
    </div>
  );
}

function CategoryDetailsDrawer({
  category,
  show,
  onHide,
  baselineLabel,
  currentLabel,
}) {
  if (!category) return null;

  const firstTransactions = category.firstCategory?.transactions || [];
  const secondTransactions = category.secondCategory?.transactions || [];
  const isIncrease = category.change > 0;
  const isDecrease = category.change < 0;

  return (
    <Offcanvas
      show={show}
      onHide={onHide}
      placement="end"
      className={styles.categoryDrawer}
      aria-labelledby="category-drawer-title"
    >
      <Offcanvas.Header closeButton>
        <div>
          <span className={styles.sectionEyebrow}>CATEGORY DETAILS</span>
          <Offcanvas.Title id="category-drawer-title">
            {category.icon ? `${category.icon} ` : ''}{category.name}
          </Offcanvas.Title>
        </div>
      </Offcanvas.Header>
      <Offcanvas.Body>
        <div className={styles.drawerSummary}>
          <div>
            <small>{baselineLabel}</small>
            <strong>{formatYearlyCurrency(category.firstAmount)}</strong>
          </div>
          <div>
            <small>{currentLabel}</small>
            <strong>{formatYearlyCurrency(category.secondAmount)}</strong>
          </div>
          <div>
            <small>Change</small>
            <strong className={
              isIncrease
                ? styles.categoryChangeIncrease
                : isDecrease
                  ? styles.categoryChangeDecrease
                  : styles.categoryChangeNeutral
            }>
              {category.change > 0 ? '+' : category.change < 0 ? '−' : ''}
              {formatYearlyCurrency(Math.abs(category.change))}
            </strong>
          </div>
        </div>

        <div className={styles.drawerTransactions}>
          <section>
            <h3>{baselineLabel}</h3>
            <TransactionList
              transactions={firstTransactions}
              emptyMessage={`No ${category.type === 'spend' ? 'expenses' : 'income'} recorded.`}
            />
          </section>
          <section>
            <h3>{currentLabel}</h3>
            <TransactionList
              transactions={secondTransactions}
              emptyMessage={`No ${category.type === 'spend' ? 'expenses' : 'income'} recorded.`}
            />
          </section>
        </div>
        <div className={styles.drawerTransactionTabs}>
          <Tabs
            id="category-transaction-month-tabs"
            defaultActiveKey="current"
            fill
            className={styles.drawerTabs}
          >
            <Tab eventKey="baseline" title={baselineLabel}>
              <TransactionList
                transactions={firstTransactions}
                emptyMessage={`No ${category.type === 'spend' ? 'expenses' : 'income'} recorded.`}
              />
            </Tab>
            <Tab eventKey="current" title={currentLabel}>
              <TransactionList
                transactions={secondTransactions}
                emptyMessage={`No ${category.type === 'spend' ? 'expenses' : 'income'} recorded.`}
              />
            </Tab>
          </Tabs>
        </div>
      </Offcanvas.Body>
    </Offcanvas>
  );
}

TransactionList.propTypes = {
  transactions: PropTypes.arrayOf(transactionPropType),
  emptyMessage: PropTypes.string.isRequired,
};

CategoryDetailsDrawer.propTypes = {
  category: categoryChangePropType,
  show: PropTypes.bool.isRequired,
  onHide: PropTypes.func.isRequired,
  baselineLabel: PropTypes.string.isRequired,
  currentLabel: PropTypes.string.isRequired,
};

export default CategoryDetailsDrawer;
