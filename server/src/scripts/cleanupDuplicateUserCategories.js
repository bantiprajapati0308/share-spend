require('dotenv').config();
const { db, FieldValue } = require('../config/firebase');

const BATCH_SIZE = 400;
const CATEGORY_GROUPS = [
    { id: 'credit_cards_bill', name: 'Credit Cards Bill', type: 'spend', aliases: ['Credit card bill'] },
    { id: 'rent', name: 'Rent', type: 'spend' },
    { id: 'transportation', name: 'Transportation', type: 'spend' },
    { id: 'borrowed_pay', name: 'Borrowed Pay', type: 'spend' },
    { id: 'emis', name: 'EMIs', type: 'spend' },
    { id: 'lent', name: 'Lent', type: 'spend' },
    { id: 'investment', name: 'Investment', type: 'spend' },
    { id: 'personal', name: 'Personal', type: 'spend' },
    { id: 'friend_spent', name: 'Friend Spent', type: 'spend', aliases: ['Friend Spend'] },
    { id: 'grocery', name: 'Grocery', type: 'spend' },
    { id: 'salary', name: 'Salary', type: 'income' },
    { id: 'bonus', name: 'Bonus', type: 'income' },
    { id: 'borrowed', name: 'Borrowed', type: 'income' },
    { id: 'repayment', name: 'Repayment', type: 'income' },
];

const normalizeName = (value) => String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

const getUidArg = () => {
    const uidIndex = process.argv.indexOf('--uid');
    return uidIndex >= 0 ? process.argv[uidIndex + 1] : process.env.TARGET_USER_UID;
};

const getCategoryNames = (group) => new Set(
    [group.name, ...(group.aliases || [])].map(normalizeName)
);

async function buildMergePlan(uid) {
    const userRef = db.collection('users').doc(uid);
    const categoriesRef = userRef.collection('categories');
    const [categoriesSnapshot, transactionsSnapshot, preferencesSnapshot] = await Promise.all([
        categoriesRef.get(),
        userRef.collection('dailySpends')
            .select('categoryId', 'categoryName', 'category', 'categoryIcon', 'type')
            .get(),
        userRef.collection('settings').doc('quickAddPreferences').get(),
    ]);

    const categoryPlans = CATEGORY_GROUPS.map((group) => {
        const names = getCategoryNames(group);
        const matchingCategories = categoriesSnapshot.docs.filter((categoryDoc) => {
            const category = categoryDoc.data();
            return category.type === group.type && names.has(normalizeName(category.name));
        });
        const canonical = matchingCategories.find((categoryDoc) => categoryDoc.id === group.id)
            || matchingCategories
                .filter((categoryDoc) => normalizeName(categoryDoc.data().name) === normalizeName(group.name))
                .sort((a, b) => a.id.localeCompare(b.id))[0]
            || null;
        const duplicateCategories = canonical
            ? matchingCategories.filter((categoryDoc) => categoryDoc.id !== canonical.id)
            : matchingCategories.length > 1 ? matchingCategories : [];
        return {
            ...group,
            canonical,
            duplicateCategories,
            matchingCategories,
        };
    });

    const unresolvableGroupNames = new Set(categoryPlans
        .filter((group) => group.duplicateCategories.length > 0 && !group.canonical)
        .map((group) => group.name));
    const groupByCategoryId = new Map();
    const groupByName = new Map();

    categoryPlans.forEach((group) => {
        group.matchingCategories.forEach((categoryDoc) => groupByCategoryId.set(categoryDoc.id, group));
        getCategoryNames(group).forEach((name) => groupByName.set(name, group));
    });

    const transactionUpdates = [];
    const canonicalCategoryUpdates = [];
    const transactionCounts = new Map(categoryPlans.map((group) => [group.id, 0]));
    let incompatibleTransactions = 0;

    categoryPlans.forEach((group) => {
        if (group.canonical && group.canonical.data().name !== group.name) {
            canonicalCategoryUpdates.push({
                ref: group.canonical.ref,
                updates: {
                    name: group.name,
                    updatedAt: FieldValue.serverTimestamp(),
                },
            });
        }
    });

    transactionsSnapshot.docs.forEach((transactionDoc) => {
        const transaction = transactionDoc.data();
        const categoryId = String(transaction.categoryId || '');
        const normalizedCategoryId = normalizeName(categoryId);
        const displayName = normalizeName(transaction.categoryName || transaction.category || '');
        const group = groupByCategoryId.get(categoryId)
            || groupByName.get(displayName)
            || groupByName.get(normalizedCategoryId);

        if (!group) return;
        if (!group.canonical) {
            unresolvableGroupNames.add(group.name);
            return;
        }
        if (transaction.type !== group.type) {
            incompatibleTransactions += 1;
            return;
        }

        const updates = {
            categoryId: group.canonical.id,
            categoryName: group.name,
            category: group.name,
            updatedAt: FieldValue.serverTimestamp(),
        };
        const category = group.canonical.data();
        if (category.emoji) updates.categoryIcon = category.emoji;

        const changed = transaction.categoryId !== updates.categoryId
            || transaction.categoryName !== updates.categoryName
            || transaction.category !== updates.category
            || (updates.categoryIcon && transaction.categoryIcon !== updates.categoryIcon);
        if (!changed) return;

        transactionCounts.set(group.id, transactionCounts.get(group.id) + 1);
        transactionUpdates.push({ ref: transactionDoc.ref, updates });
    });

    const duplicateCategoryIds = new Set(
        categoryPlans.flatMap((group) => group.duplicateCategories.map((categoryDoc) => categoryDoc.id))
    );
    const savedCategoryPaymentMethods = preferencesSnapshot.exists
        ? preferencesSnapshot.data().categoryPaymentMethods
        : null;
    const categoryPaymentMethods = savedCategoryPaymentMethods
        && typeof savedCategoryPaymentMethods === 'object'
        && !Array.isArray(savedCategoryPaymentMethods)
        ? savedCategoryPaymentMethods
        : {};
    const nextCategoryPaymentMethods = { ...categoryPaymentMethods };
    let preferencesChanged = false;

    categoryPlans.forEach((group) => {
        if (!group.canonical) return;
        group.duplicateCategories.forEach((categoryDoc) => {
            const duplicateMethod = nextCategoryPaymentMethods[categoryDoc.id];
            if (duplicateMethod && !nextCategoryPaymentMethods[group.canonical.id]) {
                nextCategoryPaymentMethods[group.canonical.id] = duplicateMethod;
            }
            if (Object.prototype.hasOwnProperty.call(nextCategoryPaymentMethods, categoryDoc.id)) {
                delete nextCategoryPaymentMethods[categoryDoc.id];
                preferencesChanged = true;
            }
        });
    });

    const duplicateGroups = categoryPlans.filter((group) => group.duplicateCategories.length > 0);
    const transactionGroups = categoryPlans.filter((group) => transactionCounts.get(group.id) > 0);
    const canonicalCategoryGroups = categoryPlans.filter((group) => (
        group.canonical && group.canonical.data().name !== group.name
    ));
    return {
        userRef,
        categoryPlans,
        duplicateGroups,
        transactionGroups,
        canonicalCategoryGroups,
        duplicateCategoryIds,
        transactionUpdates,
        canonicalCategoryUpdates,
        transactionCounts,
        incompatibleTransactions,
        unresolvableGroups: [...unresolvableGroupNames],
        preferencesChanged,
        nextCategoryPaymentMethods,
    };
}

function printPlan(plan) {
    console.log('\nCategory cleanup preview');
    if (!plan.duplicateGroups.length && !plan.transactionGroups.length && !plan.canonicalCategoryGroups.length) {
        console.log('No duplicate category documents or transaction references matching the approved category names were found.');
        return;
    }

    const relevantGroups = [...new Set([
        ...plan.duplicateGroups,
        ...plan.transactionGroups,
        ...plan.canonicalCategoryGroups,
    ])];
    relevantGroups.forEach((group) => {
        console.log(`\n${group.name} (${group.type}) → ${group.canonical ? group.canonical.id : 'canonical document missing'}`);
        if (!group.duplicateCategories.length) console.log('  No duplicate category documents; canonical category will be kept.');
        if (plan.canonicalCategoryGroups.includes(group)) {
            console.log(`  Canonical category name will be corrected: ${group.canonical.data().name} → ${group.name}`);
        }
        group.matchingCategories.forEach((categoryDoc) => {
            const marker = categoryDoc.id === group.canonical?.id ? 'KEEP' : 'MERGE';
            console.log(`  ${marker}: ${categoryDoc.id} — ${categoryDoc.data().name}`);
        });
        console.log(`  Transactions to update: ${plan.transactionCounts.get(group.id)}`);
    });

    console.log(`\nDuplicate category documents to remove: ${plan.duplicateCategoryIds.size}`);
    console.log(`Canonical category documents to normalize: ${plan.canonicalCategoryUpdates.length}`);
    console.log(`Transaction records to update: ${plan.transactionUpdates.length}`);
    console.log(`Transactions skipped due to type mismatch: ${plan.incompatibleTransactions}`);
    console.log(`Quick-add category preferences to update: ${plan.preferencesChanged ? 'yes' : 'no'}`);
    console.log('Category limit records are not changed; their amounts and date ranges may be independent.');
}

async function applyMergePlan(plan) {
    if (plan.unresolvableGroups.length) {
        throw new Error(`Canonical built-in category document missing for: ${plan.unresolvableGroups.join(', ')}. No changes were applied.`);
    }
    if (plan.incompatibleTransactions > 0) {
        throw new Error(`Found ${plan.incompatibleTransactions} transaction(s) whose type does not match the category. No changes were applied.`);
    }

    for (let offset = 0; offset < plan.transactionUpdates.length; offset += BATCH_SIZE) {
        const batch = db.batch();
        plan.transactionUpdates.slice(offset, offset + BATCH_SIZE).forEach(({ ref, updates }) => batch.update(ref, updates));
        await batch.commit();
    }

    for (let offset = 0; offset < plan.canonicalCategoryUpdates.length; offset += BATCH_SIZE) {
        const batch = db.batch();
        plan.canonicalCategoryUpdates.slice(offset, offset + BATCH_SIZE)
            .forEach(({ ref, updates }) => batch.update(ref, updates));
        await batch.commit();
    }

    if (plan.preferencesChanged) {
        await plan.userRef.collection('settings').doc('quickAddPreferences').set({
            categoryPaymentMethods: plan.nextCategoryPaymentMethods,
            updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
    }

    const duplicateCategoryDocs = plan.duplicateGroups.flatMap((group) => group.duplicateCategories);
    for (let offset = 0; offset < duplicateCategoryDocs.length; offset += BATCH_SIZE) {
        const batch = db.batch();
        duplicateCategoryDocs.slice(offset, offset + BATCH_SIZE).forEach((categoryDoc) => batch.delete(categoryDoc.ref));
        await batch.commit();
    }
}

async function main() {
    const uid = getUidArg();
    if (!uid || uid.startsWith('--')) {
        throw new Error('Provide exactly one target user with --uid <firebase-user-uid>. No users are scanned automatically.');
    }

    const apply = process.argv.includes('--apply');
    const plan = await buildMergePlan(uid);
    printPlan(plan);

    if (plan.unresolvableGroups.length) {
        throw new Error(`Cannot safely merge without the canonical built-in category document: ${plan.unresolvableGroups.join(', ')}`);
    }
    if (!apply) {
        console.log('\nDry run only. No data was changed. Review the preview, then rerun with --apply to commit these changes.');
        return;
    }

    await applyMergePlan(plan);
    console.log('\nCategory cleanup completed.');
}

main().catch((error) => {
    console.error('\nCategory cleanup failed:', error.message);
    process.exitCode = 1;
});
