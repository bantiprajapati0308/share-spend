export const getFieldExplanation = (field, confidence) => {
    const base = {
        category: 'Category was inferred based on your input. Please verify this value.',
        amount: 'Amount was inferred or estimated. Please verify this value.',
        name: 'Expense name was inferred from your input. Please verify this value.',
        date: 'Date was inferred based on the context you gave. Please verify this value.',
        time: 'Time was inferred based on the context. Please verify this value.',
        paymentMethod: 'Payment method was not clearly mentioned. Please review and select the correct payment method.',
        note: 'Note was inferred or shortened from your input. Please verify this value.',
    };

    if (field === 'paymentMethod' && confidence === 'low') {
        return 'Payment method was not clearly mentioned. Please review and select the correct payment method.';
    }

    return base[field] || 'This value was inferred and should be reviewed before saving.';
};

export const getFieldConfidenceState = ({ field, confidence, status } = {}) => {
    const level = ['high', 'medium', 'low'].includes(confidence) ? confidence : 'high';
    const state = {
        field,
        level,
        status: status || (level === 'high' ? 'verified' : 'pending'),
        explanation: getFieldExplanation(field, level),
    };

    return state;
};

export const getTransactionFieldMeta = (transaction = {}) => {
    const container = transaction.fieldMeta || {};
    const fields = ['category', 'amount', 'name', 'date', 'time', 'paymentMethod', 'note'];

    return fields.reduce((acc, field) => {
        const fieldKey = `${field}Confidence`;
        const confidence = transaction[fieldKey] || (field === 'category' ? transaction.categoryConfidence : null);
        const fieldState = container[field] || {};
        const base = getFieldConfidenceState({
            field,
            confidence: confidence || 'high',
            status: transaction[`${field}Status`] || fieldState.status || (confidence === 'high' ? 'verified' : 'pending'),
        });

        acc[field] = { ...base, ...fieldState };
        return acc;
    }, {});
};

const isVerified = (status) => status === 'verified' || status === 'confirmed';
const isUnresolvedLow = (field) => field.level === 'low' && !isVerified(field.status);

export const hasUnresolvedLowConfidence = (transaction = {}) => {
    const fieldMeta = getTransactionFieldMeta(transaction);
    return Object.values(fieldMeta).some(isUnresolvedLow);
};

export const getFirstUnresolvedLowConfidence = (transactions = []) => {
    const fields = ['name', 'amount', 'category', 'paymentMethod', 'date', 'time', 'note'];

    for (let index = 0; index < transactions.length; index += 1) {
        const fieldMeta = getTransactionFieldMeta(transactions[index]);
        const field = fields.find((name) => isUnresolvedLow(fieldMeta[name]));
        if (field) return { index, field: field === 'time' ? 'date' : field };
    }

    return null;
};

export const getReviewSaveState = (transactions = []) => {
    const unresolvedCount = transactions.reduce((count, transaction) => {
        const fieldMeta = getTransactionFieldMeta(transaction);
        const dateTimeUnresolved = isUnresolvedLow(fieldMeta.date) || isUnresolvedLow(fieldMeta.time);
        const otherUnresolved = ['name', 'amount', 'category', 'paymentMethod', 'note']
            .filter((field) => isUnresolvedLow(fieldMeta[field])).length;
        return count + otherUnresolved + Number(dateTimeUnresolved);
    }, 0);

    return {
        disabled: unresolvedCount > 0,
        unresolvedCount,
        message: unresolvedCount > 0 ? 'Please resolve the fields marked in red before saving.' : '',
    };
};

export const getIncompleteTransactionFields = (transactions = []) =>
    transactions.flatMap((transaction, index) => {
        const values = {
            name: transaction.name,
            amount: Number(transaction.amount),
            category: transaction.categoryId,
            paymentMethod: transaction.paymentMethod,
        };
        return Object.keys(values)
            .filter((field) => !values[field])
            .map((field) => ({ index, field }));
    });

export const categoryForId = (categories, categoryId) =>
    categories.find((category) => category.id === categoryId) || null;

export const transactionPayload = (transaction, category) => ({
    type: ['income', 'borrow'].includes(transaction.type) ? 'income' : 'spend',
    name: transaction.name?.trim() || 'Untitled transaction',
    amount: Number(transaction.amount),
    categoryId: category?.id || transaction.categoryId || null,
    categoryName: category?.name || 'Uncategorized',
    category: category?.name || 'Uncategorized',
    categoryIcon: category?.emoji || '🏷️',
    date: `${transaction.date}T${transaction.time || '12:00:00'}`,
    notes: transaction.note || '',
    paymentMethodId: transaction.paymentMethod || null,
});

export const displayPaymentMethod = (paymentMethods, value) => {
    const label = paymentMethods.find((method) => method.value === value)?.label || value?.replaceAll('_', ' ') || 'Not selected';
    if (/online banking/i.test(label)) return 'UPI';
    if (/credit card/i.test(label)) return 'Card';
    return label;
};
