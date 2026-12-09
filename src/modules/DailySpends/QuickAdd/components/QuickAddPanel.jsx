import { useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { OverlayTrigger, Tooltip } from 'react-bootstrap';
import { InfoCircle, Magic, XCircleFill } from 'react-bootstrap-icons';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import { quickAddApi } from '../../../../services/api/quickAddApi';
import { cancelQuickAdd, parseFailed, parseStarted, parseSucceeded, removeQuickTransaction, resetQuickAdd, setPrompt, updateQuickTransaction } from '../../../../redux/quickAddSlice';
import AIInputComposer from '../../../../components/common/AIInputComposer';
import { categoryForId, getReviewSaveState, transactionPayload } from '../quickAddUtils';
import QuickAddReview from './QuickAddReview';
import styles from '../QuickAdd.module.scss';

const pad = (value) => String(value).padStart(2, '0');

function getLocalDateTime(date = new Date()) {
    return {
        date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
        time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
    };
}

function getClientTimeContext() {
    const now = new Date();
    const offset = -now.getTimezoneOffset();
    const sign = offset >= 0 ? '+' : '-';
    const absoluteOffset = Math.abs(offset);
    const { date, time } = getLocalDateTime(now);
    return {
        clientTimestamp: `${date}T${time}:${pad(now.getSeconds())}${sign}${pad(Math.floor(absoluteOffset / 60))}:${pad(absoluteOffset % 60)}`,
        timezoneOffset: offset,
    };
}

function QuickAddPanel({ categories, onAddTransactionsBulk }) {
    const dispatch = useDispatch();
    const { prompt, status, transactions, warnings, error, tokenUsage } = useSelector((state) => state.quickAdd);
    const paymentMethods = useSelector((state) => state.appConfig.paymentMethods);
    const [saving, setSaving] = useState(false);
    const parseRequestId = useRef(0);

    const parsePrompt = async ({ text, image }) => {
        if (!text && !image) return toast.error('Describe a transaction or attach a receipt image first');
        const requestId = ++parseRequestId.current;
        const currentContext = getClientTimeContext();
        dispatch(parseStarted());
        const response = await quickAddApi.parse(text, image, {
            ...currentContext,
        });
        if (requestId !== parseRequestId.current) return;
        if (!response.success) {
            dispatch(parseFailed(response.error));
            return;
        }
        dispatch(parseSucceeded(response.data));
    };

    const cancelDraft = () => {
        parseRequestId.current += 1;
        dispatch(cancelQuickAdd());
    };

    const updateTransaction = (index, changes) => dispatch(updateQuickTransaction({ index, changes }));

    const saveTransactions = async () => {
        if (getReviewSaveState(transactions).disabled) {
            toast.error('Please resolve the fields marked in red before saving.');
            return;
        }

        const incomplete = transactions.find((transaction) => !transaction.name || !Number(transaction.amount) || !transaction.categoryId || !transaction.paymentMethod);
        if (incomplete) return toast.error('Select a category and payment method, and check the name and amount before saving.');

        setSaving(true);
        try {
            const payloads = transactions.map((transaction) => transactionPayload(transaction, categoryForId(categories, transaction.categoryId)));
            await onAddTransactionsBulk(payloads);
            toast.success(`${transactions.length} transaction${transactions.length === 1 ? '' : 's'} saved successfully`);
            dispatch(resetQuickAdd());
        } catch (saveError) {
            toast.error(saveError.message || 'Could not save transactions');
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className={styles.quickAddPanel} aria-label="Quick Add transactions">
            <div className={styles.quickAddHeader}>
                <h3 className={styles.quickAddTitle}><Magic size={17} aria-hidden="true" /> Add transactions with AI</h3>
                <div className={styles.quickAddHeaderActions}>
                    <OverlayTrigger
                        placement="top"
                        trigger={['hover', 'focus', 'click']}
                        overlay={(
                            <Tooltip id="quick-add-ai-tooltip">
                                AI reads your description or receipt, extracts transaction details like amount, merchant, date, category, and payment method, then prepares drafts for you to review before saving.
                            </Tooltip>
                        )}
                    >
                        <button
                            type="button"
                            className={styles.quickAddInfoButton}
                            aria-label="About AI Quick Add"
                        >
                            <InfoCircle size={16} />
                        </button>
                    </OverlayTrigger>
                    {status !== 'idle' && (
                        <button type="button" className={styles.clearButton} onClick={cancelDraft} aria-label="Cancel Quick Add" title="Cancel Quick Add">
                            <XCircleFill size={18} />
                        </button>
                    )}
                </div>
            </div>
            {status !== 'review' && <>
                <AIInputComposer
                    value={prompt}
                    onChange={(value) => dispatch(setPrompt(value))}
                    onSubmit={parsePrompt}
                    showMicButton={false}
                    submitOnEnter={false}
                    placeholder="Describe transactions..."
                    busy={status === 'loading'}
                />
                {status === 'loading' && <div className={styles.processing}><span className={styles.processingOrb} /><div><strong>Analyzing your input…</strong><small>Finding transactions, categories, dates and payment methods.</small></div></div>}
                {status === 'error' && <div className={styles.parseError}><XCircleFill size={17} /> {error || 'Unable to analyze this input. Please try again.'}</div>}
            </>}
            {status === 'review' && (
                <QuickAddReview
                    transactions={transactions}
                    categories={categories}
                    paymentMethods={paymentMethods}
                    warnings={warnings}
                    tokenUsage={tokenUsage}
                    onChange={updateTransaction}
                    onRemove={(index) => dispatch(removeQuickTransaction(index))}
                    onSave={saveTransactions}
                    saving={saving}
                />
            )}
        </section>
    );
}

QuickAddPanel.propTypes = {
    categories: PropTypes.array.isRequired,
    onAddTransactionsBulk: PropTypes.func.isRequired,
};
export default QuickAddPanel;
