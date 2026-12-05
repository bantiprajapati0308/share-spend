const { db, FieldValue } = require('../../config/firebase');
const { ok, fail, notFound } = require('../../utils/response');
const DailySpendRepository = require('../../repositories/DailySpendRepository');
const UserRepository = require('../../repositories/UserRepository');
const DailySpendService = require('../../services/DailySpendService');
const { normalizeDateString } = require('../../utils/dateUtils');

const col = (uid) => db.collection('users').doc(uid).collection('dailySpends');
const catCol = (uid) => db.collection('users').doc(uid).collection('categories');
const quickAddPreferencesDoc = (uid) => db.collection('users')
    .doc(uid)
    .collection('settings')
    .doc('quickAddPreferences');

/** Shared ID for the credit-card payment method and its companion income category. */
const CREDIT_CARD_ID = 'credit_card';

const getTransactionYears = async (req, res) => {
    try {
        const snapshot = await col(req.uid)
            .select('date', 'isCreditCardCompanion')
            .get();
        const years = new Set();
        snapshot.docs.forEach((doc) => {
            const transaction = doc.data();
            if (transaction.isCreditCardCompanion === true || !transaction.date) return;
            const date = transaction.date;
            const match = typeof date === 'string' ? date.match(/^(\d{4})-\d{2}-\d{2}/) : null;
            if (match) {
                years.add(Number(match[1]));
                return;
            }
            const parsedDate = date instanceof Date ? date : typeof date.toDate === 'function' ? date.toDate() : null;
            if (parsedDate instanceof Date && !Number.isNaN(parsedDate.getTime())) {
                years.add(parsedDate.getFullYear());
            }
        });
        ok(res, [...years].sort((a, b) => b - a));
    } catch (e) {
        fail(res, e.message);
    }
};

/** Fetches the credit-card-spend income category from the user's own categories collection. */
const getCreditCardCategory = async (uid) => {
    const snap = await catCol(uid).doc(CREDIT_CARD_ID).get();
    return snap.exists ? { id: snap.id, ...snap.data() } : null;
};

/**
 * Builds the companion income entry data for a credit-card spend transaction.
 * The `creditCardSpendId` field links the companion to its parent for cleanup on delete.
 */
const buildCreditCardIncome = (spendBody, spendId, category) => ({
    type: 'income',
    name: spendBody.name,
    amount: spendBody.amount,
    categoryId: CREDIT_CARD_ID,
    categoryName: category.name,
    category: category.name,
    categoryIcon: category.emoji || '💳',
    date: spendBody.date,
    notes: '',
    paymentMethodId: null,
    creditCardSpendId: spendId,
    isCreditCardCompanion: true,
});

const addCategoryPaymentMethodsToBatch = (batch, uid, transactions, timestamp) => {
    const categoryPaymentMethods = {};
    for (const transaction of transactions) {
        if (
            typeof transaction.categoryId === 'string'
            && transaction.categoryId
            && typeof transaction.paymentMethodId === 'string'
            && transaction.paymentMethodId
            && transaction.isCreditCardCompanion !== true
        ) {
            categoryPaymentMethods[transaction.categoryId] = transaction.paymentMethodId;
        }
    }

    if (Object.keys(categoryPaymentMethods).length) {
        batch.set(quickAddPreferencesDoc(uid), {
            categoryPaymentMethods,
            updatedAt: timestamp,
        }, { merge: true });
    }
};

// GET /api/daily-spends?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD[&type=spend|income]
const getTransactions = async (req, res) => {
    try {
        const { type, startDate, endDate } = req.query;

        let query = col(req.uid);
        let docs;

        if (startDate && endDate) {
            const startBound = startDate;
            const endBound = `${endDate}T23:59:59.999`;
            const snap = await query
                .where('date', '>=', startBound)
                .where('date', '<=', endBound)
                .get();
            docs = snap.docs
                .map((d) => ({ id: d.id, ...d.data() }))
                .sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
        } else if (type) {
            // Legacy: type-only filter (composite index: type ASC, createdAt DESC)
            const snap = await query
                .where('type', '==', type)
                .orderBy('createdAt', 'desc')
                .get();
            docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        } else {
            // No filter — full collection ordered by creation time (fallback / admin use)
            const snap = await query.orderBy('createdAt', 'desc').get();
            docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        }

        ok(res, docs);
    } catch (e) {
        fail(res, e.message);
    }
};

// POST /api/daily-spends
const addTransaction = async (req, res) => {
    try {
        const now = FieldValue.serverTimestamp();
        const data = { ...req.body, userId: req.uid, createdAt: now, updatedAt: now };
        const ref = col(req.uid).doc();
        const batch = db.batch();
        batch.set(ref, data);
        addCategoryPaymentMethodsToBatch(batch, req.uid, [req.body], now);

        let companion = null;
        if (req.body.type === 'spend' && req.body.paymentMethodId === CREDIT_CARD_ID) {
            const ccCategory = await getCreditCardCategory(req.uid);
            if (ccCategory) {
                const companionData = {
                    ...buildCreditCardIncome(req.body, ref.id, ccCategory),
                    userId: req.uid,
                    createdAt: now,
                    updatedAt: now,
                };
                const companionRef = col(req.uid).doc();
                batch.set(companionRef, companionData);
                companion = { id: companionRef.id, ...buildCreditCardIncome(req.body, ref.id, ccCategory) };
            }
        }

        await batch.commit();

        if (req.body.type === 'spend') {
            const latestDate = normalizeDateString(req.body.date);
            if (latestDate) {
                const user = await UserRepository.getUser(req.uid);
                const currentLastEntry = user ? normalizeDateString(user.lastSpendEntry) : null;
                const updatedLastEntry = DailySpendService.computeLastSpendEntryOnAdd(latestDate, currentLastEntry);
                if (updatedLastEntry && updatedLastEntry !== currentLastEntry) {
                    await UserRepository.updateLastSpendEntry(req.uid, updatedLastEntry);
                }
            }
        }

        ok(res, { id: ref.id, ...req.body, ...(companion && { _companion: companion }) }, 201);
    } catch (e) {
        fail(res, e.message);
    }
};

// POST /api/daily-spends/bulk
// Writes all reviewed Quick Add transactions in one Firestore batch so a
// multi-transaction prompt cannot lose earlier entries during repeated saves.
const addTransactionsBulk = async (req, res) => {
    try {
        const transactions = req.body?.transactions;
        if (!Array.isArray(transactions) || transactions.length === 0) {
            return fail(res, 'transactions must be a non-empty array', 400);
        }
        if (transactions.length > 20) {
            return fail(res, 'A maximum of 20 transactions can be saved at once', 400);
        }

        const needsCreditCardCategory = transactions.some((transaction) => (
            transaction.type === 'spend' && transaction.paymentMethodId === CREDIT_CARD_ID
        ));
        const creditCardCategory = needsCreditCardCategory ? await getCreditCardCategory(req.uid) : null;
        const now = FieldValue.serverTimestamp();
        const batch = db.batch();
        const created = [];

        for (const transaction of transactions) {
            const ref = col(req.uid).doc();
            batch.set(ref, { ...transaction, userId: req.uid, createdAt: now, updatedAt: now });
            const result = { id: ref.id, ...transaction };

            if (transaction.type === 'spend' && transaction.paymentMethodId === CREDIT_CARD_ID && creditCardCategory) {
                const companionRef = col(req.uid).doc();
                const companion = buildCreditCardIncome(transaction, ref.id, creditCardCategory);
                batch.set(companionRef, { ...companion, userId: req.uid, createdAt: now, updatedAt: now });
                result._companion = { id: companionRef.id, ...companion };
            }
            created.push(result);
        }

        addCategoryPaymentMethodsToBatch(batch, req.uid, transactions, now);

        await batch.commit();

        const user = await UserRepository.getUser(req.uid);
        const currentLastEntry = user ? normalizeDateString(user.lastSpendEntry) : null;
        const latestSpendDate = transactions
            .filter((transaction) => transaction.type === 'spend')
            .map((transaction) => normalizeDateString(transaction.date))
            .filter(Boolean)
            .sort()
            .pop();
        const updatedLastEntry = DailySpendService.computeLastSpendEntryOnAdd(latestSpendDate, currentLastEntry);
        if (updatedLastEntry && updatedLastEntry !== currentLastEntry) {
            await UserRepository.updateLastSpendEntry(req.uid, updatedLastEntry);
        }

        return ok(res, { transactions: created }, 201);
    } catch (e) {
        return fail(res, e.message);
    }
};

// PUT /api/daily-spends/:id
// Syncs the companion credit-card income entry (if any) automatically:
//   - Still credit card  → patch companion amount + date
//   - Switched away      → delete companion
//   - Switched to CC     → create new companion
const updateTransaction = async (req, res) => {
    try {
        const now = FieldValue.serverTimestamp();
        const ref = col(req.uid).doc(req.params.id);
        const existing = await ref.get();
        if (!existing.exists) return notFound(res, 'Transaction not found');

        const previous = { id: existing.id, ...existing.data() };
        const updateBatch = db.batch();
        updateBatch.update(ref, { ...req.body, updatedAt: now });
        addCategoryPaymentMethodsToBatch(updateBatch, req.uid, [{ ...previous, ...req.body }], now);
        await updateBatch.commit();

        const isNowCreditCard =
            req.body.type === 'spend' && req.body.paymentMethodId === CREDIT_CARD_ID;

        const companionSnap = await col(req.uid)
            .where('creditCardSpendId', '==', req.params.id)
            .limit(1)
            .get();
        const hasCompanion = !companionSnap.empty;

        let _companion = null;
        let _deletedCompanionId = null;

        if (isNowCreditCard && hasCompanion) {
            const companionRef = companionSnap.docs[0].ref;
            const patch = { amount: req.body.amount, date: req.body.date, updatedAt: now };
            await companionRef.update(patch);
            _companion = { id: companionSnap.docs[0].id, ...companionSnap.docs[0].data(), ...patch };
        } else if (isNowCreditCard && !hasCompanion) {
            const ccCategory = await getCreditCardCategory(req.uid);
            if (ccCategory) {
                const companionData = {
                    ...buildCreditCardIncome(req.body, req.params.id, ccCategory),
                    userId: req.uid,
                    createdAt: now,
                    updatedAt: now,
                };
                const companionRef = await col(req.uid).add(companionData);
                _companion = { id: companionRef.id, ...buildCreditCardIncome(req.body, req.params.id, ccCategory) };
            }
        } else if (!isNowCreditCard && hasCompanion) {
            _deletedCompanionId = companionSnap.docs[0].id;
            await companionSnap.docs[0].ref.delete();
        }

        const currentUser = await UserRepository.getUser(req.uid);
        const currentLastEntry = currentUser ? normalizeDateString(currentUser.lastSpendEntry) : null;
        const updatedLastEntry = await DailySpendService.computeLastSpendEntryOnUpdate(
            previous.date,
            previous.type,
            req.body.date,
            req.body.type,
            currentLastEntry
        );

        if (updatedLastEntry !== currentLastEntry) {
            if (updatedLastEntry) {
                await UserRepository.updateLastSpendEntry(req.uid, updatedLastEntry);
            } else {
                const fallbackDate = await DailySpendRepository.getLatestSpendDate(req.uid);
                await UserRepository.updateLastSpendEntry(req.uid, fallbackDate);
            }
        }

        ok(res, {
            id: req.params.id,
            ...req.body,
            ...(_companion && { _companion }),
            ...(_deletedCompanionId && { _deletedCompanionId }),
        });
    } catch (e) {
        fail(res, e.message);
    }
};

// DELETE /api/daily-spends/:id
// Also deletes the linked companion income entry (if any) created for credit-card spends.
const deleteTransaction = async (req, res) => {
    try {
        const spendRef = col(req.uid).doc(req.params.id);
        const existing = await spendRef.get();
        if (!existing.exists) return notFound(res, 'Transaction not found');

        const deletedTransaction = { id: existing.id, ...existing.data() };

        const companionSnap = await col(req.uid)
            .where('creditCardSpendId', '==', req.params.id)
            .limit(1)
            .get();

        const batch = db.batch();
        batch.delete(spendRef);
        let deletedCompanionId = null;
        if (!companionSnap.empty) {
            deletedCompanionId = companionSnap.docs[0].id;
            batch.delete(companionSnap.docs[0].ref);
        }

        await batch.commit();

        const currentUser = await UserRepository.getUser(req.uid);
        const currentLastEntry = currentUser ? normalizeDateString(currentUser.lastSpendEntry) : null;
        const updatedLastEntry = await DailySpendService.computeLastSpendEntryOnDelete(
            req.uid,
            deletedTransaction.date,
            deletedTransaction.type,
            currentLastEntry
        );

        if (updatedLastEntry !== currentLastEntry) {
            await UserRepository.updateLastSpendEntry(req.uid, updatedLastEntry);
        }

        ok(res, { deleted: true, deletedCompanionId });
    } catch (e) {
        fail(res, e.message);
    }
};

module.exports = {
    getTransactionYears,
    getTransactions,
    addTransaction,
    addTransactionsBulk,
    updateTransaction,
    deleteTransaction,
};
