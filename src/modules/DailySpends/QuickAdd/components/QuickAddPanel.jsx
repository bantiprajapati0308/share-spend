import { useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Check, ChevronRight, CupHotFill, FuelPumpFill, ForkKnife, Magic, XCircleFill } from 'react-bootstrap-icons';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import { quickAddApi } from '../../../../services/api/quickAddApi';
import { cancelQuickAdd, parseFailed, parseStarted, parseSucceeded, removeQuickTransaction, resetQuickAdd, setPrompt, updateQuickTransaction } from '../../../../redux/quickAddSlice';
import AIInputComposer from '../../../../components/common/AIInputComposer';
import { categoryForId, transactionPayload } from '../quickAddUtils';
import QuickAddReview from './QuickAddReview';
import styles from '../QuickAdd.module.scss';

const examples = [
    { text: 'Spent ₹200 on fuel and ₹90 on snacks', icon: FuelPumpFill, tone: 'fuel' },
    { text: 'weekly SIP of 250 via upi morning 8:00 AM', icon: Magic, tone: 'investment' },
    { text: 'Paid ₹1,200 for dinner with UPI', icon: ForkKnife, tone: 'dining' },
    { text: 'Coffee ₹150 at CCD', icon: CupHotFill, tone: 'coffee' },
    { text: 'Paid ₹800 for electricity bill online', icon: Magic, tone: 'bills' },
    { text: 'Received ₹5,000 from a friend', icon: Magic, tone: 'income' },
];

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

function getTargetAtSelection(text, textarea) {
    const start = textarea?.selectionStart ?? text.length;
    const end = textarea?.selectionEnd ?? start;
    if (text.slice(start, end).includes('\n')) return null;

    const lineNumber = text.slice(0, start).split('\n').length - 1;
    const lineStart = start === 0 ? 0 : text.lastIndexOf('\n', start - 1) + 1;
    const lineEnd = text.indexOf('\n', end);
    const selectedText = text.slice(start, end).trim();
    const targetText = selectedText || text.slice(lineStart, lineEnd === -1 ? text.length : lineEnd).trim();
    return targetText ? {
        lineNumber,
        targetText,
        selected: Boolean(selectedText),
        selectionEnd: end,
        lineStart,
        lineEnd: lineEnd === -1 ? text.length : lineEnd,
    } : null;
}

function QuickAddPanel({ categories, onAddTransactionsBulk }) {
    const dispatch = useDispatch();
    const { prompt, status, transactions, warnings, error, tokenUsage } = useSelector((state) => state.quickAdd);
    const paymentMethods = useSelector((state) => state.appConfig.paymentMethods);
    const [transactionOverrides, setTransactionOverrides] = useState([]);
    const [draftTime, setDraftTime] = useState(() => getLocalDateTime().time);
    const [saving, setSaving] = useState(false);
    const [showMoreExamples, setShowMoreExamples] = useState(false);
    const parseRequestId = useRef(0);
    const promptInputRef = useRef(null);
    const defaultPaymentMethod = paymentMethods.find((method) => method.value === 'upi')?.value
        || paymentMethods[0]?.value
        || 'upi';

    const parsePrompt = async ({ text, image }) => {
        if (!text && !image) return toast.error('Describe a transaction or attach a receipt image first');
        const requestId = ++parseRequestId.current;
        const currentContext = getClientTimeContext();
        dispatch(parseStarted());
        const response = await quickAddApi.parse(text, image, {
            ...currentContext,
            defaultPaymentMethod,
            transactionOverrides,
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
        setTransactionOverrides([]);
        dispatch(cancelQuickAdd());
    };

    const updateTransaction = (index, changes) => dispatch(updateQuickTransaction({ index, changes }));
    const applyOverrideToCurrentEntry = (field, value, displayValue) => {
        const target = getTargetAtSelection(prompt, promptInputRef.current);
        if (!target) {
            toast.info('Select one transaction, or place the cursor on its line, before choosing a chip.');
            return false;
        }

        const existingIndex = transactionOverrides.findIndex((entry) => (
            entry.lineNumber === target.lineNumber
            && (target.selected
                ? entry.targetText.toLowerCase() === target.targetText.toLowerCase()
                : true)
        ));
        const existing = existingIndex >= 0 ? transactionOverrides[existingIndex] : null;
        const line = prompt.slice(target.lineStart, target.lineEnd);
        const oldDisplayValue = existing?.displayValues?.[field];
        const oldDisplayIndex = oldDisplayValue ? line.lastIndexOf(oldDisplayValue) : -1;
        let updatedLine;
        let cursorInLine;

        if (oldDisplayIndex >= 0) {
            updatedLine = `${line.slice(0, oldDisplayIndex)}${displayValue}${line.slice(oldDisplayIndex + oldDisplayValue.length)}`;
            cursorInLine = oldDisplayIndex + displayValue.length;
        } else {
            const insertIndex = target.selected ? target.selectionEnd - target.lineStart : line.length;
            const needsSpaceBefore = insertIndex > 0 && !/\s/.test(line[insertIndex - 1]);
            const needsSpaceAfter = insertIndex < line.length && !/\s/.test(line[insertIndex]);
            const before = needsSpaceBefore ? ' ' : '';
            const after = needsSpaceAfter ? ' ' : '';
            updatedLine = `${line.slice(0, insertIndex)}${before}${displayValue}${after}${line.slice(insertIndex)}`;
            cursorInLine = insertIndex + before.length + displayValue.length;
        }

        const updatedPrompt = `${prompt.slice(0, target.lineStart)}${updatedLine}${prompt.slice(target.lineEnd)}`;
        dispatch(setPrompt(updatedPrompt));
        requestAnimationFrame(() => {
            const textarea = promptInputRef.current;
            textarea?.focus();
            const cursor = target.lineStart + cursorInLine;
            textarea?.setSelectionRange(cursor, cursor);
        });

        const nextEntry = {
            ...(existing || target),
            lineNumber: target.lineNumber,
            targetText: existing?.targetText || target.targetText,
            [field]: value,
            displayValues: { ...(existing?.displayValues || {}), [field]: displayValue },
        };
        setTransactionOverrides((current) => {
            if (existingIndex < 0) return [...current, nextEntry];
            return current.map((entry, index) => index === existingIndex ? nextEntry : entry);
        });
        return true;
    };

    const saveTransactions = async () => {
        const unresolvedLow = transactions.some((transaction) => {
            if (transaction.categoryConfidence === 'low' && transaction.categoryStatus !== 'confirmed') return true;
            if (transaction.paymentMethodConfidence === 'low' && transaction.paymentMethodStatus !== 'confirmed') return true;
            if (transaction.amountConfidence === 'low' && transaction.amountStatus !== 'confirmed') return true;
            if (transaction.nameConfidence === 'low' && transaction.nameStatus !== 'confirmed') return true;
            return false;
        });

        if (unresolvedLow) {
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
            setTransactionOverrides([]);
            dispatch(resetQuickAdd());
        } catch (saveError) {
            toast.error(saveError.message || 'Could not save transactions');
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className={styles.quickAddPanel}>
            <div className={styles.quickAddHeader}><div><span className={styles.quickAddEyebrow}><Magic size={14} /> AI assisted</span><h3>Add transactions with AI</h3><p>Type your transactions or attach a receipt image. Review everything before analyzing and saving.</p></div>{status !== 'idle' && <button type="button" className={styles.clearButton} onClick={cancelDraft}>Cancel</button>}</div>
            {status !== 'review' && <>
                <AIInputComposer
                    value={prompt}
                    onChange={(value) => dispatch(setPrompt(value))}
                    onSubmit={parsePrompt}
                    onPasteSms={(text) => parsePrompt({ text })}
                    textareaRef={promptInputRef}
                    placeholder="What did you spend on?"
                    busy={status === 'loading'}
                />
                <div className={styles.quickOverrideChips}>
                    <div className={styles.timeOverride}>
                        <input
                            type="time"
                            step="60"
                            className={`${styles.overrideChip} ${styles.timeOverrideInput}`}
                            aria-label="Choose transaction time"
                            value={draftTime}
                            onChange={(event) => setDraftTime(event.target.value)}
                        />
                        <button
                            type="button"
                            className={styles.timeApplyButton}
                            aria-label="Apply selected time to this transaction"
                            title="Apply time"
                            onClick={() => draftTime && applyOverrideToCurrentEntry('time', draftTime, draftTime)}
                        >
                            <Check size={14} />
                        </button>
                    </div>
                    <button type="button" className={styles.overrideChip} onClick={() => applyOverrideToCurrentEntry('paymentMethod', 'credit_card', 'Credit Card')}>💳 Credit Card</button>
                    <button type="button" className={styles.overrideChip} onClick={() => applyOverrideToCurrentEntry('paymentMethod', 'upi', 'Online Pay')}>📱 Online Pay</button>
                </div>
                <p className={styles.overrideHint}>Select a transaction text or put the cursor on its line. Chip choices add a simple value beside that entry.</p>
                <div className={styles.examplesHeading}><span>☀️ Try these examples</span><button type="button" onClick={() => setShowMoreExamples((showing) => !showing)} aria-expanded={showMoreExamples}>{showMoreExamples ? 'See less' : 'See more'} <ChevronRight size={13} className={showMoreExamples ? styles.chevronExpanded : ''} /></button></div>
                <div className={styles.examples}>{examples.slice(0, showMoreExamples ? examples.length : 2).map(({ text, icon: ExampleIcon, tone }) => <button type="button" key={text} className={styles[`example${tone}`]} onClick={() => dispatch(setPrompt(text))}><ExampleIcon size={18} /><span>{text}</span></button>)}</div>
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
