import { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { CheckCircleFill, Cpu, ExclamationCircleFill, InfoCircle } from 'react-bootstrap-icons';
import QuickAddReviewCard from './QuickAddReviewCard';
import { getFirstUnresolvedLowConfidence, getIncompleteTransactionFields, getReviewSaveState } from '../quickAddUtils';
import styles from '../QuickAdd.module.scss';

function QuickAddReview({ transactions, categories, paymentMethods, warnings, tokenUsage, onChange, onRemove, onSave, saving }) {
    const needsReview = transactions.some((item) => ['categoryConfidence', 'amountConfidence', 'nameConfidence', 'dateConfidence', 'timeConfidence', 'paymentMethodConfidence', 'noteConfidence'].some((key) => item[key] === 'low' || item[key] === 'medium'));
    const saveState = getReviewSaveState(transactions);
    const reviewMessages = [
        ...(needsReview ? ['Please review the highlighted fields before saving. AI suggestions can be wrong.'] : []),
        ...(saveState.message ? [saveState.message] : []),
        ...warnings,
    ];
    const total = transactions.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    const [showReviewMessages, setShowReviewMessages] = useState(false);
    const [showTokenUsage, setShowTokenUsage] = useState(false);
    const [showValidationAlert, setShowValidationAlert] = useState(false);
    const [showRequiredErrors, setShowRequiredErrors] = useState(false);
    const reviewInfoRef = useRef(null);
    const tokenUsageRef = useRef(null);
    const highlightTimeoutRef = useRef(null);
    const highlightedFieldsRef = useRef([]);
    const firstUnresolvedField = getFirstUnresolvedLowConfidence(transactions);

    const highlightFields = useCallback((fields) => {
        highlightedFieldsRef.current.forEach((element) => element.classList.remove(styles.fieldNeedsAttention));
        if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);

        const elements = fields
            .map(({ index, field }) => document.getElementById(`quick-add-field-${index}-${field}`))
            .filter(Boolean);
        highlightedFieldsRef.current = elements;
        elements.forEach((element) => {
            // Restart the animation when Save is tapped again before it finishes.
            element.getBoundingClientRect();
            element.classList.add(styles.fieldNeedsAttention);
        });

        const firstElement = elements[0];
        if (firstElement) {
            const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            firstElement.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
            firstElement.querySelector('input, select, textarea, [role="combobox"]')?.focus({ preventScroll: true });
        }

        highlightTimeoutRef.current = setTimeout(() => {
            elements.forEach((element) => element.classList.remove(styles.fieldNeedsAttention));
            highlightedFieldsRef.current = [];
            highlightTimeoutRef.current = null;
        }, 1800);
    }, []);

    const focusLowConfidenceField = useCallback((transactionIndex, field) => {
        highlightFields([{ index: transactionIndex, field }]);
    }, [highlightFields]);

    const handleSave = useCallback(() => {
        const incompleteFields = getIncompleteTransactionFields(transactions);
        if (incompleteFields.length) {
            setShowRequiredErrors(true);
            highlightFields(incompleteFields);
            onSave();
            return;
        }
        if (firstUnresolvedField) {
            setShowValidationAlert(true);
            focusLowConfidenceField(firstUnresolvedField.index, firstUnresolvedField.field);
            return;
        }
        onSave();
    }, [transactions, firstUnresolvedField, highlightFields, focusLowConfidenceField, onSave]);

    useEffect(() => {
        if (!firstUnresolvedField) setShowValidationAlert(false);
    }, [firstUnresolvedField]);

    useEffect(() => () => {
        if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
        highlightedFieldsRef.current.forEach((element) => element.classList.remove(styles.fieldNeedsAttention));
    }, []);

    useEffect(() => {
        if (!showReviewMessages) return undefined;
        const handlePointerDown = (event) => {
            if (!reviewInfoRef.current?.contains(event.target)) setShowReviewMessages(false);
        };
        document.addEventListener('pointerdown', handlePointerDown);
        return () => document.removeEventListener('pointerdown', handlePointerDown);
    }, [showReviewMessages]);

    useEffect(() => {
        if (!showTokenUsage) return undefined;
        const handlePointerDown = (event) => {
            if (!tokenUsageRef.current?.contains(event.target)) setShowTokenUsage(false);
        };
        document.addEventListener('pointerdown', handlePointerDown);
        return () => document.removeEventListener('pointerdown', handlePointerDown);
    }, [showTokenUsage]);

    useEffect(() => {
        const handleEnterToSave = (event) => {
            const target = event.target;
            if (
                event.key === 'Enter'
                && !event.shiftKey
                && !event.ctrlKey
                && !event.metaKey
                && !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target?.tagName)
            ) {
                event.preventDefault();
                if (!saving && transactions.length) handleSave();
            }
        };
        document.addEventListener('keydown', handleEnterToSave);
        return () => document.removeEventListener('keydown', handleEnterToSave);
    }, [handleSave, saving, transactions.length]);

    return (
        <section className={styles.reviewSection} aria-live="polite">
            {showValidationAlert && saveState.unresolvedCount > 0 && (
                <div className={styles.reviewValidationAlert} role="alert">
                    <ExclamationCircleFill size={17} aria-hidden="true" />
                    <span>Fix {saveState.unresolvedCount} low-confidence field{saveState.unresolvedCount === 1 ? '' : 's'} before saving.</span>
                </div>
            )}
            <div className={styles.reviewHeading}>
                <div><span className={styles.foundPill}><CheckCircleFill size={14} /> {transactions.length} draft{transactions.length === 1 ? '' : 's'} found</span><h4>Check details, then save</h4></div>
                <div className={styles.reviewHeadingActions}>
                    {tokenUsage && <span ref={tokenUsageRef} className={`${styles.tokenUsageWrap} ${showTokenUsage ? styles.tokenUsageTooltipOpen : ''}`}>
                        <button
                            type="button"
                            className={styles.tokenUsageButton}
                            aria-label="View AI input and output token usage"
                            aria-describedby="quick-add-token-usage"
                            aria-expanded={showTokenUsage}
                            onClick={() => setShowTokenUsage((visible) => !visible)}
                        >
                            <Cpu size={14} /> Tokens
                        </button>
                        <span id="quick-add-token-usage" className={styles.tokenUsageTooltip} role="tooltip">
                            <strong>AI token usage</strong>
                            <span>Input: {tokenUsage.inputTokens?.toLocaleString() ?? 'Unavailable'} tokens</span>
                            <span>Output: {tokenUsage.outputTokens?.toLocaleString() ?? 'Unavailable'} tokens</span>
                        </span>
                    </span>}
                    {reviewMessages.length > 0 && <span ref={reviewInfoRef} className={`${styles.reviewInfoWrap} ${showReviewMessages ? styles.reviewInfoTooltipOpen : ''}`}>
                        <button
                            type="button"
                            className={styles.reviewInfoButton}
                            aria-label="View review messages"
                            title={reviewMessages.join('\n')}
                            aria-describedby="quick-add-review-messages"
                            aria-expanded={showReviewMessages}
                            onClick={() => setShowReviewMessages((visible) => !visible)}
                        >
                            <InfoCircle size={18} />
                        </button>
                        <span id="quick-add-review-messages" className={styles.reviewInfoTooltip} role="tooltip">
                            {reviewMessages.map((message, index) => <span key={`${message}-${index}`}>{message}</span>)}
                        </span>
                    </span>}
                </div>
            </div>
            <div className={styles.reviewList}>{transactions.map((transaction, index) => (
                <QuickAddReviewCard
                    key={index}
                    transaction={transaction}
                    index={index}
                    categories={categories}
                    paymentMethods={paymentMethods}
                    onChange={onChange}
                    onRemove={onRemove}
                    onFocusField={focusLowConfidenceField}
                    showRequiredErrors={showRequiredErrors}
                />
            ))}</div>
            <div className={styles.reviewFooter}>
                <div><span>Total amount</span><strong>₹{total.toLocaleString('en-IN')}</strong></div>
                <button
                    type="button"
                    className={`${styles.saveButton} ${saveState.disabled ? styles.saveButtonWarning : ''}`}
                    disabled={saving || !transactions.length}
                    onClick={handleSave}
                >
                    {saving
                        ? 'Saving…'
                        : saveState.disabled
                            ? `Fix ${saveState.unresolvedCount} Required`
                            : `Save (${transactions.length})`}
                </button>
            </div>
        </section>
    );
}

QuickAddReview.propTypes = {
    transactions: PropTypes.array.isRequired,
    categories: PropTypes.array.isRequired,
    paymentMethods: PropTypes.array.isRequired,
    warnings: PropTypes.array.isRequired,
    tokenUsage: PropTypes.shape({
        inputTokens: PropTypes.number,
        outputTokens: PropTypes.number,
    }),
    onChange: PropTypes.func.isRequired,
    onRemove: PropTypes.func.isRequired,
    onSave: PropTypes.func.isRequired,
    saving: PropTypes.bool.isRequired,
};
QuickAddReview.defaultProps = {
    tokenUsage: null,
};
export default QuickAddReview;
