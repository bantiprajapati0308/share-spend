import PropTypes from 'prop-types';
import { CheckCircleFill, ExclamationCircleFill, ExclamationTriangleFill, Trash3 } from 'react-bootstrap-icons';
import { categoryForId, displayPaymentMethod, getFieldExplanation, getIncompleteTransactionFields } from '../quickAddUtils';
import DatePickerInput from '../../../../utils/DatePickerInput';
import { formatLocalDate } from '../../utils/dateUtils';
import PersonNameDropdown from '../../../../components/common/PersonNameDropdown';
import { TRANSACTION_TYPES } from '../../../BorrowLend/constants/transactionTypes';
import styles from '../QuickAdd.module.scss';

const CONFIDENCE_WEIGHT = { high: 0, medium: 1, low: 2 };

function ReviewField({
    field,
    label,
    index,
    confidence,
    status,
    invalid = false,
    onConfirm,
    onFocusField,
    prefix,
    children,
}) {
    const isVerified = status === 'verified' || status === 'confirmed';
    const tone = isVerified && confidence !== 'high'
        ? 'Verified'
        : confidence[0].toUpperCase() + confidence.slice(1);
    const showIndicator = confidence !== 'high';
    const IndicatorIcon = isVerified
        ? CheckCircleFill
        : confidence === 'low'
            ? ExclamationCircleFill
            : ExclamationTriangleFill;

    return (
        <div
            id={`quick-add-field-${index}-${field}`}
            tabIndex="-1"
            className={`${styles.reviewValue} ${styles[`reviewField${field[0].toUpperCase()}${field.slice(1)}`]}`}
        >
            <span>{label}</span>
            <div className={`${styles.reviewInputWrap} ${showIndicator ? styles.reviewInputWrapWithIndicator : ''} ${styles[`reviewControl${tone}`]} ${invalid ? styles.reviewInputInvalid : ''}`}>
                {prefix && <span className={styles.reviewAmountPrefix}>{prefix}</span>}
                {children}
                {showIndicator && (
                    isVerified
                        ? <span className={`${styles.reviewFieldIndicator} ${styles.reviewFieldVerified}`} role="img" aria-label={`${label} verified`}><IndicatorIcon size={16} aria-hidden="true" /></span>
                        : <button
                            type="button"
                            className={`${styles.reviewFieldIndicator} ${confidence === 'low' ? styles.reviewFieldLow : styles.reviewFieldMedium}`}
                            onClick={() => (confidence === 'low' ? onFocusField(index, field) : onConfirm(field))}
                            aria-label={confidence === 'low' ? `Review ${label}` : `Confirm ${label}`}
                            title={confidence === 'low' ? getFieldExplanation(field, confidence) : `Confirm ${label}`}
                        >
                            <IndicatorIcon size={16} aria-hidden="true" />
                        </button>
                )}
            </div>
        </div>
    );
}

ReviewField.propTypes = {
    field: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    index: PropTypes.number.isRequired,
    confidence: PropTypes.oneOf(['high', 'medium', 'low']).isRequired,
    status: PropTypes.string.isRequired,
    invalid: PropTypes.bool,
    onConfirm: PropTypes.func.isRequired,
    onFocusField: PropTypes.func.isRequired,
    prefix: PropTypes.node,
    children: PropTypes.node.isRequired,
};

ReviewField.defaultProps = {
    prefix: null,
};

function QuickAddReviewCard({ transaction, index, categories, paymentMethods, onChange, onRemove, onFocusField, showRequiredErrors = false }) {
    const category = categoryForId(categories, transaction.categoryId);
    const transactionTypeLabel = ({
        expense: 'Expense',
        income: 'Income',
        lend: 'Lend',
        borrow: 'Borrow',
    })[transaction.type] || 'Expense';
    const categoryName = String(category?.name || '').trim().toLowerCase();
    const personNameType = ['lent', 'repayment'].includes(categoryName)
        ? TRANSACTION_TYPES.GAVE
        : ['borrowed', 'borrowed pay'].includes(categoryName)
            ? TRANSACTION_TYPES.TOOK
            : null;
    const nameLabel = personNameType
        ? 'Person name'
        : ['income', 'borrow'].includes(transaction.type) ? 'Income name' : 'Expense name';
    const update = (changes) => onChange(index, changes);
    const incompleteFields = showRequiredErrors ? getIncompleteTransactionFields([transaction]) : [];
    const stateFor = (field) => {
        const confidence = transaction[`${field}Confidence`] || 'high';
        return {
            confidence,
            status: transaction[`${field}Status`] || (confidence === 'high' ? 'verified' : 'pending'),
            invalid: incompleteFields.some((item) => item.field === field),
        };
    };
    const dateStates = [stateFor('date'), stateFor('time')];
    const dateState = {
        confidence: dateStates.reduce((lower, current) => (
            CONFIDENCE_WEIGHT[current.confidence] > CONFIDENCE_WEIGHT[lower.confidence] ? current : lower
        )).confidence,
        status: dateStates.every((state) => state.status === 'verified' || state.status === 'confirmed') ? 'verified' : 'pending',
    };
    const availableCategories = categories.filter((item) => item.isEnable && item.type === (['income', 'borrow'].includes(transaction.type) ? 'income' : 'spend'));

    const confirmField = (field) => {
        if (field === 'date') {
            update({ dateStatus: 'verified', timeStatus: 'verified' });
            return;
        }
        update({ [`${field}Status`]: 'verified' });
    };

    const confirmEditedField = (field, changes) => {
        if (field === 'date') {
            update({
                ...changes,
                dateStatus: 'verified',
                timeStatus: 'verified',
            });
            return;
        }
        update({
            ...changes,
            [`${field}Status`]: 'verified',
        });
    };

    const date = transaction.date || formatLocalDate(new Date());
    const time = (transaction.time || '12:00').slice(0, 5);

    return (
        <article className={styles.reviewCard}>
            <div className={styles.reviewRowTop}>
                <span className={styles.transactionNumber}>{index + 1}</span>
                <div className={styles.reviewMainInfo}>
                    <span className={styles.reviewType}>{transactionTypeLabel} draft</span>
                </div>
                <div className={styles.reviewActions}>
                    <button
                        type="button"
                        className={styles.trashButton}
                        onClick={() => onRemove(index)}
                        aria-label={`Remove ${transactionTypeLabel.toLowerCase()} transaction ${index + 1}`}
                        title="Remove transaction"
                    >
                        <Trash3 size={15} />
                    </button>
                </div>
            </div>

            <div className={styles.reviewValueGrid}>
                <ReviewField field="name" label={nameLabel} index={index} {...stateFor('name')} onConfirm={confirmField} onFocusField={onFocusField}>
                    {personNameType
                        ? <PersonNameDropdown
                            value={transaction.name || ''}
                            onChange={(name) => confirmEditedField('name', { name, title: name })}
                            type={personNameType}
                            placeholder="Select person"
                            className={styles.personNameDropdown}
                        />
                        : <input
                            aria-label={`Title for transaction ${index + 1}`}
                            aria-invalid={stateFor('name').invalid || undefined}
                            value={transaction.name || ''}
                            onChange={(event) => confirmEditedField('name', { name: event.target.value, title: event.target.value })}
                        />}
                </ReviewField>

                <ReviewField field="amount" label="Amount" index={index} {...stateFor('amount')} onConfirm={confirmField} onFocusField={onFocusField} prefix="₹">
                    <input
                        aria-label={`Amount for transaction ${index + 1}`}
                        aria-invalid={stateFor('amount').invalid || undefined}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        value={transaction.amount ?? ''}
                        onChange={(event) => confirmEditedField('amount', {
                            amount: event.target.value === '' ? null : Number(event.target.value),
                        })}
                    />
                </ReviewField>

                <ReviewField field="category" label="Category" index={index} {...stateFor('category')} onConfirm={confirmField} onFocusField={onFocusField}>
                    <select
                        aria-label={`Category for transaction ${index + 1}`}
                        aria-invalid={stateFor('category').invalid || undefined}
                        value={transaction.categoryId || ''}
                        onChange={(event) => {
                            const selectedCategory = availableCategories.find((option) => option.id === event.target.value);
                            confirmEditedField('category', {
                                categoryId: event.target.value || null,
                                category: selectedCategory?.name || null,
                            });
                        }}
                    >
                        <option value="">Choose category</option>
                        {availableCategories.map((option) => <option key={option.id} value={option.id}>{option.emoji} {option.name}</option>)}
                    </select>
                </ReviewField>

                <ReviewField field="paymentMethod" label="Payment method" index={index} {...stateFor('paymentMethod')} onConfirm={confirmField} onFocusField={onFocusField}>
                    <select
                        aria-label={`Payment method for transaction ${index + 1}`}
                        aria-invalid={stateFor('paymentMethod').invalid || undefined}
                        value={transaction.paymentMethod || ''}
                        onChange={(event) => confirmEditedField('paymentMethod', { paymentMethod: event.target.value || null })}
                    >
                        <option value="">Choose payment method</option>
                        {paymentMethods.map((method) => <option key={method.value} value={method.value}>{displayPaymentMethod(paymentMethods, method.value)}</option>)}
                    </select>
                </ReviewField>

                <ReviewField field="date" label="Date & time" index={index} {...dateState} onConfirm={confirmField} onFocusField={onFocusField}>
                    <DatePickerInput
                        value={`${date}T${time}`}
                        onChange={(value) => {
                            const [nextDate, nextTime] = value.split('T');
                            if (nextDate && nextTime) confirmEditedField('date', { date: nextDate, time: nextTime });
                        }}
                        maxDate={formatLocalDate(new Date())}
                        placeholder="Select date & time"
                        showTimeSelect
                    />
                </ReviewField>

                <ReviewField field="note" label="Notes" index={index} {...stateFor('note')} onConfirm={confirmField} onFocusField={onFocusField}>
                    <textarea
                        aria-label={`Notes for transaction ${index + 1}`}
                        placeholder="Add a note..."
                        rows={2}
                        value={transaction.note || ''}
                        onChange={(event) => confirmEditedField('note', { note: event.target.value })}
                    />
                </ReviewField>
            </div>
        </article>
    );
}

QuickAddReviewCard.propTypes = {
    transaction: PropTypes.object.isRequired,
    index: PropTypes.number.isRequired,
    categories: PropTypes.array.isRequired,
    paymentMethods: PropTypes.array.isRequired,
    onChange: PropTypes.func.isRequired,
    onRemove: PropTypes.func.isRequired,
    onFocusField: PropTypes.func.isRequired,
    showRequiredErrors: PropTypes.bool,
};

export default QuickAddReviewCard;
