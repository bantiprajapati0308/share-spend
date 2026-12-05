const { ok, fail, badRequest } = require('../utils/response');
const { parseText } = require('../services/ai/aiParserService');
const { db } = require('../config/firebase');
const { DEFAULT_TIMEZONE } = require('../config/aiConfig');

const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

// Minimal validation for the QuickAddResponse schema described in the task.
function validateParsedResponse(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (!Array.isArray(obj.transactions)) return false;
    if (!Array.isArray(obj.warnings)) return false;
    if (!Array.isArray(obj.missingFields)) return false;

    for (const t of obj.transactions) {
        if (typeof t !== 'object') return false;
        if (!['expense', 'income', 'lend', 'borrow'].includes(t.type)) return false;
        if (!(typeof t.amount === 'number' || t.amount === null)) return false;
        const stringOrNull = (v) => v === null || typeof v === 'string';
        const confidenceOrNull = (v) => v === null || ['high', 'medium', 'low'].includes(v);
        if (!stringOrNull(t.categoryId)) return false;
        if (!confidenceOrNull(t.categoryConfidence)) return false;
        if (!stringOrNull(t.name)) return false;
        if (!stringOrNull(t.date)) return false;
        if (!confidenceOrNull(t.dateConfidence)) return false;
        if (!stringOrNull(t.time)) return false;
        if (!confidenceOrNull(t.timeConfidence)) return false;
        if (!stringOrNull(t.paymentMethod)) return false;
        if (!confidenceOrNull(t.paymentMethodConfidence)) return false;
        if (!stringOrNull(t.note)) return false;
        if (typeof t.inferredFields?.dateInferred !== 'boolean') return false;
        if (typeof t.inferredFields?.timeInferred !== 'boolean') return false;
        if (typeof t.inferredFields?.paymentInferred !== 'boolean') return false;
    }

    return true;
}

// Fetch active categories for server-side name/ID mapping.
async function getUserCategories(uid) {
    try {
        const snap = await db.collection('users').doc(uid).collection('categories').where('isEnable', '==', true).get();
        return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (e) {
        // Silence errors — AI can function without this context
        return [];
    }
}

// GET payment methods from master config — optional context for the AI.
async function getPaymentMethods() {
    try {
        const snap = await db.collection('appConfig').doc('masterConfig').get();
        const pms = snap.exists ? snap.data().paymentMethods || [] : [];
        // Ensure each entry has { value, label }
        return pms.map(pm => ({ value: pm.value, label: pm.label }));
    } catch (e) {
        return [];
    }
}

async function getRecentTransactions(uid) {
    const snapshot = await db.collection('users')
        .doc(uid)
        .collection('dailySpends')
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get();

    return snapshot.docs
        .filter((doc) => doc.data().isCreditCardCompanion !== true)
        .map((doc) => {
            const transaction = doc.data();
            const textOrNull = (value, maxLength) => (
                typeof value === 'string' ? value.slice(0, maxLength) : null
            );
            return {
                type: textOrNull(transaction.type, 20),
                name: textOrNull(transaction.name, 100),
                category: textOrNull(transaction.categoryName || transaction.category, 100),
                categoryId: textOrNull(transaction.categoryId, 100),
                paymentMethod: textOrNull(transaction.paymentMethodId, 50),
            };
        });
}

async function getQuickAddPreferences(uid) {
    const snapshot = await db.collection('users')
        .doc(uid)
        .collection('settings')
        .doc('quickAddPreferences')
        .get();
    return snapshot.exists ? snapshot.data() : {};
}

async function getResponsePreferences(uid) {
    const snapshot = await db.collection('users')
        .doc(uid)
        .collection('settings')
        .doc('responsePreferences')
        .get();
    const saved = snapshot.exists ? snapshot.data() : {};
    return {
        language: ['English', 'Hindi'].includes(saved.language) ? saved.language : 'English',
        tone: ['professional', 'casual'].includes(saved.tone) ? saved.tone : 'professional',
    };
}

function getCurrentDateTime(timezone, now = new Date()) {
    const resolvedTimezone = timezone || DEFAULT_TIMEZONE;
    const parts = new Intl.DateTimeFormat('en', {
        timeZone: resolvedTimezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(now);
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));

    return {
        currentDate: `${values.year}-${values.month}-${values.day}`,
        currentTime: `${values.hour}:${values.minute}:${values.second}`,
    };
}

function getClientDateTime(clientTimestamp, timezoneOffset) {
    if (clientTimestamp === undefined && timezoneOffset === undefined) {
        return { ...getCurrentDateTime(DEFAULT_TIMEZONE), timezone: DEFAULT_TIMEZONE };
    }

    if (
        typeof clientTimestamp !== 'string'
        || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(clientTimestamp)
        || !isValidDate(clientTimestamp.slice(0, 10))
        || !Number.isInteger(timezoneOffset)
        || timezoneOffset < -840
        || timezoneOffset > 840
    ) {
        return null;
    }
    const timestamp = Date.parse(clientTimestamp);
    if (!Number.isFinite(timestamp)) return null;

    const localDate = new Date(timestamp + timezoneOffset * 60 * 1000);
    const pad = (value) => String(value).padStart(2, '0');
    const sign = timezoneOffset >= 0 ? '+' : '-';
    const absoluteOffset = Math.abs(timezoneOffset);
    return {
        currentDate: `${localDate.getUTCFullYear()}-${pad(localDate.getUTCMonth() + 1)}-${pad(localDate.getUTCDate())}`,
        currentTime: `${pad(localDate.getUTCHours())}:${pad(localDate.getUTCMinutes())}`,
        timezone: `UTC${sign}${pad(Math.floor(absoluteOffset / 60))}:${pad(absoluteOffset % 60)}`,
    };
}

function isValidDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isSupportedContextValue(value) {
    return typeof value === 'string' && value.trim().length > 0 && value.length <= 100;
}

function sanitizeOverrides(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const overrides = {};
    if (['expense', 'income', 'lend', 'borrow'].includes(value.type)) overrides.type = value.type;
    if (isSupportedContextValue(value.paymentMethod)) overrides.paymentMethod = value.paymentMethod;
    if (isValidDate(value.date)) overrides.date = value.date;
    if (typeof value.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.time)) overrides.time = value.time;
    return overrides;
}

function sanitizeTransactionOverrides(value) {
    if (!Array.isArray(value)) return [];
    return value.slice(0, 20).reduce((overrides, entry) => {
        const validTargetText = typeof entry?.targetText === 'string'
            && entry.targetText.trim().length > 0
            && entry.targetText.length <= 500;
        if (
            !entry
            || typeof entry !== 'object'
            || !Number.isInteger(entry.lineNumber)
            || entry.lineNumber < 0
            || entry.lineNumber > 2000
            || !validTargetText
        ) return overrides;

        const sanitized = {
            lineNumber: entry.lineNumber,
            targetText: entry.targetText.slice(0, 500),
        };
        if (isValidDate(entry.date)) sanitized.date = entry.date;
        if (typeof entry.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(entry.time)) sanitized.time = entry.time;
        if (isSupportedContextValue(entry.paymentMethod)) sanitized.paymentMethod = entry.paymentMethod;
        if (['expense', 'income', 'lend', 'borrow'].includes(entry.type)) sanitized.type = entry.type;
        if (Object.keys(sanitized).length > 2) overrides.push(sanitized);
        return overrides;
    }, []);
}

// POST /api/quick-add/parse
const parse = async (req, res) => {
    try {
        const {
            text = '',
            image = null,
            clientTimestamp,
            timezoneOffset,
            defaultPaymentMethod,
            recentCategoryPaymentMethods = {},
            transactionOverrides = [],
            overrides = {},
        } = req.body || {};
        if (typeof text !== 'string' || (!text.trim() && !image)) return badRequest(res, 'Add a description or receipt image');
        const clientDateTime = getClientDateTime(clientTimestamp, timezoneOffset);
        if (!clientDateTime) return badRequest(res, 'Provide a valid client timestamp and timezone offset');

        let validatedImage = null;
        if (image) {
            if (typeof image.data !== 'string' || !ALLOWED_IMAGE_TYPES.has(image.mimeType)) {
                return badRequest(res, 'Use a JPEG, PNG, or WebP image');
            }
            const base64 = image.data.replace(/^data:image\/(?:jpeg|png|webp);base64,/, '');
            if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return badRequest(res, 'The image data is invalid');
            const imageBuffer = Buffer.from(base64, 'base64');
            if (!imageBuffer.length || imageBuffer.length > MAX_IMAGE_BYTES) {
                return badRequest(res, 'Image must be smaller than 1.5 MB');
            }
            validatedImage = { data: imageBuffer.toString('base64'), mimeType: image.mimeType };
        }

        const uid = req.uid; // set by auth middleware

        // Provide optional context to the AI — helps mapping but not required.
        const [categories, paymentMethods, recentTransactions, preferences, responsePreferences] = await Promise.all([
            getUserCategories(uid),
            getPaymentMethods(),
            getRecentTransactions(uid),
            getQuickAddPreferences(uid),
            getResponsePreferences(uid),
        ]);
        const categoryNamesById = new Map(categories.map((category) => [category.id, category.name]));
        const categoryNamesByName = new Map(
            categories.map((category) => [String(category.name).toLowerCase(), category.name])
        );
        const paymentMethodLabels = new Map(paymentMethods.map((method) => [method.value, method.label]));
        const categoryPaymentHabits = {};
        const clientCategoryPaymentMethods = recentCategoryPaymentMethods
            && typeof recentCategoryPaymentMethods === 'object'
            && !Array.isArray(recentCategoryPaymentMethods)
            ? recentCategoryPaymentMethods
            : {};
        Object.entries(clientCategoryPaymentMethods).slice(0, 30).forEach(([category, method]) => {
            if (isSupportedContextValue(category) && isSupportedContextValue(method)) {
                categoryPaymentHabits[category] = method;
            }
        });
        const savedHabits = preferences.categoryPaymentMethods || {};
        if (savedHabits && typeof savedHabits === 'object' && !Array.isArray(savedHabits)) {
            Object.entries(savedHabits).forEach(([category, method]) => {
                if (isSupportedContextValue(category) && isSupportedContextValue(method)) {
                    categoryPaymentHabits[categoryNamesById.get(category) || category] = method;
                }
            });
        }

        const promptHistory = recentTransactions.map(({ type, name, category, categoryId, paymentMethod }) => {
            const categoryValue = category || categoryId;
            const categoryName = typeof categoryValue === 'string'
                ? categoryNamesById.get(categoryValue) || categoryNamesByName.get(categoryValue.toLowerCase()) || null
                : null;
            if (categoryName && isSupportedContextValue(paymentMethod) && !categoryPaymentHabits[categoryName]) {
                categoryPaymentHabits[categoryName] = paymentMethod;
            }
            return {
                type,
                name,
                category: categoryName,
                paymentMethod: paymentMethodLabels.get(paymentMethod) || null,
            };
        });
        const { currentDate, currentTime, timezone } = clientDateTime;
        const requestedDefaultPaymentMethod = isSupportedContextValue(defaultPaymentMethod)
            ? defaultPaymentMethod
            : preferences.defaultPaymentMethod || 'upi';

        const parsed = await parseText(text, {
            currentDate,
            currentTime,
            clientTimestamp,
            timezoneOffset,
            categories,
            paymentMethods,
            timezone,
            recentTransactions: promptHistory,
            defaultPaymentMethod: requestedDefaultPaymentMethod,
            recentCategoryPaymentMethods: categoryPaymentHabits,
            transactionOverrides: sanitizeTransactionOverrides(transactionOverrides),
            overrides: sanitizeOverrides(overrides),
            responseLanguage: responsePreferences.language,
            responseTone: responsePreferences.tone,
            image: validatedImage,
        });

        // Validate structure
        if (!validateParsedResponse(parsed)) {
            console.error('[quickAddController] Invalid AI response structure', { uid, parsedSample: JSON.stringify(parsed).slice(0, 200) });
            return fail(res, 'AI returned an invalid response');
        }

        // All good — return parsed JSON to the client
        return ok(res, parsed);
    } catch (err) {
        // Log error with minimal diagnostics (do not expose API key or full user input)
        try {
            console.error('[quickAddController] Error parsing quick-add text:', err?.message || err);
            if (err.code) console.error('[quickAddController] err.code:', err.code);
            if (err.cause && err.cause.message) console.error('[quickAddController] err.cause.message:', err.cause.message);
            if (err.diagnostic) console.error('[quickAddController] diagnostic keys:', Object.keys(err.diagnostic || {}).slice(0, 10));
            if (err.diagnostic?.transactionKeys) console.error('[quickAddController] AI transaction keys:', err.diagnostic.transactionKeys);
        } catch (logErr) {
            console.error('[quickAddController] error while logging parse error');
        }

        if (err.code === 'NO_API_KEY') {
            return fail(res, 'AI service not configured', 503);
        }
        if (err.code === 'INVALID_JSON') {
            return fail(res, 'AI produced invalid JSON', 502);
        }
        if (err.code === 'INVALID_AI_OUTPUT') {
            return fail(res, 'AI produced an invalid structured response', 502);
        }
        if (err.code === 'AI_GENERATION_FAILED') {
            return fail(res, 'AI generation failed', 502);
        }
        return fail(res, 'Failed to parse input', 500);
    }
};

module.exports = { parse };
