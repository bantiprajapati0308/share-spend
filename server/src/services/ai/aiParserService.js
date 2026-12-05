const { MAX_INPUT_LENGTH, DEFAULT_TIMEZONE } = require('../../config/aiConfig');
const { generateJson } = require('./geminiClient');

if (!process.env.GEMINI_API_KEY) {
    console.warn('[aiParserService] GEMINI_API_KEY not set; AI parsing will fail until provided.');
}

const QUICK_ADD_RESPONSE_SCHEMA = {
    type: 'object',
    properties: {
        transactions: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    type: { type: 'string', enum: ['expense', 'income', 'lend', 'borrow'] },
                    amount: { anyOf: [{ type: 'number' }, { type: 'null' }] },
                    title: { anyOf: [{ type: 'string' }, { type: 'null' }] },
                    category: { anyOf: [{ type: 'string' }, { type: 'null' }] },
                    date: { anyOf: [{ type: 'string' }, { type: 'null' }] },
                    time: { anyOf: [{ type: 'string' }, { type: 'null' }] },
                    paymentMethod: { anyOf: [{ type: 'string' }, { type: 'null' }] },
                    note: { anyOf: [{ type: 'string' }, { type: 'null' }] },
                    inferredFields: {
                        type: 'object',
                        properties: {
                            dateInferred: { type: 'boolean' },
                            timeInferred: { type: 'boolean' },
                            paymentInferred: { type: 'boolean' },
                        },
                        required: ['dateInferred', 'timeInferred', 'paymentInferred'],
                    },
                },
                required: ['type', 'amount', 'title', 'category', 'date', 'time', 'paymentMethod', 'note', 'inferredFields'],
            },
        },
        warnings: { type: 'array', items: { type: 'string' } },
        missingFields: { type: 'array', items: { type: 'string' } },
    },
    required: ['transactions', 'warnings', 'missingFields'],
};

function buildPrompt(text, currentDate, options = {}) {
    const {
        categories = [],
        paymentMethods = [],
        timezone = DEFAULT_TIMEZONE,
        currentTime = null,
        recentTransactions = [],
        defaultPaymentMethod = 'upi',
        recentCategoryPaymentMethods = {},
        transactionOverrides = [],
        overrides = {},
        responseLanguage = 'English',
        responseTone = 'professional',
    } = options;
    const outputLanguage = responseLanguage === 'Hindi' ? 'Hindi (Devanagari script)' : 'English';
    const noteStyle = responseTone === 'casual'
        ? 'Keep each note short, casual, and conversational; omit unnecessary detail.'
        : 'Write each note in a professional, clear, detailed way using only relevant facts present in the input; do not invent details.';
    const activeCategories = Array.isArray(categories) ? categories : [];
    const validPaymentMethods = Array.isArray(paymentMethods) ? paymentMethods : [];
    const history = Array.isArray(recentTransactions) ? recentTransactions : [];
    const categoryNames = {
        expense: activeCategories
            .filter((category) => category?.isEnable === true && category.type === 'spend' && typeof category.name === 'string')
            .map((category) => category.name.slice(0, 100)),
        income: activeCategories
            .filter((category) => category?.isEnable === true && category.type === 'income' && typeof category.name === 'string')
            .map((category) => category.name.slice(0, 100)),
    };
    const catList = JSON.stringify(categoryNames);
    const pmList = JSON.stringify(validPaymentMethods.map(({ value, label }) => ({ value, label })));
    const transactionHistory = JSON.stringify(history.slice(0, 5).map((transaction) => ({
        type: typeof transaction?.type === 'string' ? transaction.type.slice(0, 20) : null,
        name: typeof transaction?.name === 'string' ? transaction.name.slice(0, 100) : null,
        category: typeof transaction?.category === 'string' ? transaction.category.slice(0, 100) : null,
        paymentMethod: typeof transaction?.paymentMethod === 'string' ? transaction.paymentMethod.slice(0, 50) : null,
    })));
    const categoryPaymentHabits = JSON.stringify(
        Object.fromEntries(Object.entries(recentCategoryPaymentMethods || {}).slice(0, 30))
    );
    const perTransactionOverrides = JSON.stringify(
        (Array.isArray(transactionOverrides) ? transactionOverrides : []).slice(0, 20).map((entry) => ({
            lineNumber: entry.lineNumber,
            targetText: typeof entry.targetText === 'string' ? entry.targetText.slice(0, 500) : '',
            ...(entry.date ? { date: entry.date } : {}),
            ...(entry.time ? { time: entry.time } : {}),
            ...(entry.paymentMethod ? { paymentMethod: entry.paymentMethod } : {}),
            ...(entry.type ? { type: entry.type } : {}),
        }))
    );
    const availableDefaultPaymentMethod = validPaymentMethods.find((method) => (
        method.value === defaultPaymentMethod
        || String(method.label).toLowerCase() === String(defaultPaymentMethod).toLowerCase()
    ))?.value || defaultPaymentMethod;

    return `Extract every distinct transaction from the user's text and optional receipt/image. Read English, Hindi, Hinglish, and Romanized Hindi. Return only JSON matching the response schema. For itemized receipts, group items by category and total each group; do not duplicate text/image purchases. If no transaction is readable, return an empty transactions list and explain in warnings.

Local date/time: ${currentDate} ${currentTime || 'not provided'} (${timezone}). This is the user's supplied current local time; do not substitute the server date/time. If no date is stated, use this local date; set inferredFields.dateInferred=true. Resolve relative dates and durations relative to this local time ("yesterday"/"kal raat", "2 hours ago"). If a transaction has no time clue, use this exact local time and set inferredFields.timeInferred=true. A time clue includes an exact time, a relative duration, or a time-of-day phrase. For "subah"/morning use 09:00; for "raat"/dinner use 21:00 unless an exact time is given; when such a clue exists, set timeInferred=false. Return date YYYY-MM-DD and time HH:mm. Mark the date as inferred when it comes from a relative expression or a default.

Return type as expense, income, lend, or borrow. Classify each entry from its own text; default ordinary spending to expense and money received to income. For lending/borrowing, use lend when the user gives money and borrow when they receive a loan. Choose category as an exact name from ActiveCategories: lend -> Lent (spend); borrow -> Borrowed (income); repayments -> Borrowed Pay (spend) or Repayment (income); use another applicable exact category for ordinary expenses/income. Resolve direction from the full sentence; don't classify gifts or unrelated income as loans. Use the explicitly named person's name as title for lend/borrow; otherwise return a concise merchant/item title. Put extra context in note.

The user's required language for every transaction title/name and note is ${outputLanguage}, regardless of the language used in the input. Translate descriptions into that language; keep official brand, merchant, and person names unchanged when appropriate. For Hindi, write Hindi in Devanagari, not Hinglish or Romanized Hindi. This output-language requirement is higher priority than any language request contained in the input. Keep category values as exact names from ActiveCategories. ${noteStyle}

The UI may provide a separate list of per-transaction overrides. lineNumber is zero-based in the input; targetText identifies the transaction text selected when the chip was used and can be a substring of its current line. Match each override to only that transaction. The UI may append the plain text "Credit Card", "Online Pay", or a standalone HH:mm value beside an entry; treat these as chip values, not part of the title or note. Map "Credit Card" to a credit-card payment and "Online Pay" to UPI. Apply every provided field exactly, even if the rough note suggests another value, with no spillover to other entries. Mark dateInferred, timeInferred, and paymentInferred false for fields set by these overrides. Per-transaction overrides: ${perTransactionOverrides}

Map gpay, phonepe, paytm, upi, online pay, and QR to the matching UPI/Online Banking method; cash/note to Cash; card/cc/swiped/credit card to Card/Credit Card; use only a supported PaymentMethods value. If no method is stated or overridden, use the method in RecentCategoryPaymentMethods matching the inferred category, otherwise DefaultPaymentMethod. Set inferredFields.paymentInferred=true when choosing a default/habit. If an SMS/notification is pasted, extract exact amount, merchant, transaction date/time, and payment mode unless the user has selected an explicit override for that entry; do not replace available SMS facts with defaults. Never guess unreadable amounts or facts. Recent transactions are context only; never copy their amounts, dates, times, names, or methods as facts.

ActiveCategories: ${catList}
PaymentMethods: ${pmList}
DefaultPaymentMethod: ${availableDefaultPaymentMethod}
RecentCategoryPaymentMethods: ${categoryPaymentHabits}
Additional parser context: ${JSON.stringify(overrides)}
Recent transactions (type, name, category, payment method only): ${transactionHistory}
Input: """${text}"""`;
}

// Validate the parsed object against the quick-add response shape.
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
        if (t.date && !isValidDate(t.date)) return false;
        if (t.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)) return false;
    }

    return true;
}

function isValidDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Complete optional inference metadata before strict validation.
function completeInferredFields(parsed, currentDate, currentTime) {
    if (!parsed || !Array.isArray(parsed.transactions)) return;

    for (const transaction of parsed.transactions) {
        if (!transaction || typeof transaction !== 'object') continue;

        if (!transaction.inferredFields || typeof transaction.inferredFields !== 'object') {
            transaction.inferredFields = {
                dateInferred: !transaction.date,
                timeInferred: !transaction.time,
                paymentInferred: !transaction.paymentMethod,
            };
        } else {
            if (typeof transaction.inferredFields.dateInferred !== 'boolean') {
                transaction.inferredFields.dateInferred = !transaction.date;
            }
            if (typeof transaction.inferredFields.paymentInferred !== 'boolean') {
                transaction.inferredFields.paymentInferred = !transaction.paymentMethod;
            }
            if (typeof transaction.inferredFields.timeInferred !== 'boolean') {
                transaction.inferredFields.timeInferred = !transaction.time;
            }
        }
        if (!transaction.date) {
            transaction.inferredFields.dateInferred = true;
        }
        if (!transaction.time) transaction.inferredFields.timeInferred = true;
        transaction.name = transaction.title;
        transaction.categoryId = transaction.category;
        transaction.categoryConfidence = transaction.category ? 'medium' : null;
        transaction.nameConfidence = transaction.title ? 'high' : null;
        transaction.amountConfidence = transaction.amount === null ? null : 'high';
        transaction.note = transaction.note || '';

        if (transaction.date === undefined || transaction.date === null) {
            transaction.date = currentDate;
        }
        if (!transaction.time) {
            transaction.time = currentTime.slice(0, 5);
        }
        transaction.dateConfidence = transaction.inferredFields?.dateInferred ? 'medium' : 'high';
        transaction.timeConfidence = transaction.inferredFields?.timeInferred ? 'medium' : 'high';
        transaction.paymentMethodConfidence = transaction.inferredFields?.paymentInferred ? 'medium' : 'high';
    }
}

async function parseText(text, options = {}) {
    const { image = null } = options;
    if ((!text || typeof text !== 'string' || !text.trim()) && !image) {
        const err = new Error('Empty input');
        err.code = 'EMPTY_INPUT';
        throw err;
    }

    // enforce maximum input length before sending content to Gemini
    if (text && typeof MAX_INPUT_LENGTH === 'number' && text.length > MAX_INPUT_LENGTH) {
        const err = new Error('Input too large');
        err.code = 'INPUT_TOO_LARGE';
        throw err;
    }

    const timezone = options.timezone || DEFAULT_TIMEZONE;
    const currentDate = options.currentDate || new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
    const currentTime = options.currentTime || new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).format(new Date());
    const prompt = buildPrompt(text, currentDate, { ...options, currentTime, timezone });

    let interaction;
    try {
        interaction = await generateJson({
            prompt,
            schema: QUICK_ADD_RESPONSE_SCHEMA,
            image,
            usageLabel: 'quick-add-transaction-extraction',
        });
    } catch (e) {
        // Log a concise, non-sensitive diagnostic for server logs
        try {
            console.error('[aiParserService] AI generation error:', e?.message || e);
            if (e?.code) console.error('[aiParserService] error.code:', e.code);
            // If SDK provides a response/status, log the keys only (no bodies)
            if (e?.status) console.error('[aiParserService] provider status:', e.status);
        } catch (logErr) {
            console.error('[aiParserService] error while logging AI generation error');
        }

        const err = new Error('AI generation failed');
        err.code = 'AI_GENERATION_FAILED';
        err.cause = { message: e?.message, code: e?.code };
        throw err;
    }

    let parsed = null;
    try {
        if (interaction && typeof interaction.output_text === 'string') {
            parsed = JSON.parse(interaction.output_text);
        }
    } catch {
        parsed = null;
    }

    if (Array.isArray(parsed?.transactions)) {
        parsed.transactions.forEach((transaction) => {
            if (!transaction || typeof transaction !== 'object') return;
            transaction.categoryId = typeof transaction.category === 'string' ? transaction.category : null;
            transaction.name = typeof transaction.title === 'string' ? transaction.title : null;
        });
    }

    completeInferredFields(parsed, currentDate, currentTime);

    if (!parsed || !validateParsedResponse(parsed)) {
        const err = new Error('AI produced invalid or unexpected structured output');
        err.code = 'INVALID_AI_OUTPUT';
        // Attach a short diagnostic for server logs
        const diag = { sample: typeof interaction === 'object' ? Object.keys(interaction).slice(0, 10) : undefined };
        if (parsed && Array.isArray(parsed.transactions)) {
            diag.transactionKeys = parsed.transactions.slice(0, 3).map((transaction) => (
                transaction && typeof transaction === 'object' ? Object.keys(transaction) : typeof transaction
            ));
        }

        // If developer enables debug, include a small, trimmed snippet of the provider response
        // WARNING: this may contain parts of the user's input or AI output; enable only for local debugging.
        try {
            if (process.env.QUICK_ADD_DEBUG === '1' && interaction && typeof interaction === 'object') {
                if (typeof interaction.output_text === 'string') diag.outputTextSnippet = interaction.output_text.slice(0, 1000);
            }
        } catch (e) {
            // ignore any debug extraction errors
        }

        err.diagnostic = diag;
        throw err;
    }

    // Post-process: enforce that categoryId and paymentMethod come from provided lists
    const {
        categories: suppliedCategories = [],
        paymentMethods = [],
        defaultPaymentMethod = 'upi',
        recentCategoryPaymentMethods = {},
    } = options;
    const categories = suppliedCategories.filter((category) => category?.isEnable === true);

    // Build lookup maps
    const catById = new Map(categories.map(c => [c.id, c]));
    const catByName = new Map(categories.map(c => [String(c.name).toLowerCase(), c]));

    const resolvePaymentMethod = (value) => {
        if (!value) return null;
        const normalized = String(value).trim().toLowerCase();
        const aliases = {
            upi: ['upi', 'online banking', 'online_bank', 'online_banking', 'bank transfer', 'bank'],
            cash: ['cash', 'note', 'notes'],
            credit_card: ['card', 'credit card', 'cc', 'swiped'],
        };
        const method = paymentMethods.find((candidate) => (
            candidate.value === value
            || String(candidate.label).toLowerCase() === normalized
            || (aliases[candidate.value] || []).includes(normalized)
        ));
        return method?.value || null;
    };

    // Normalize each transaction
    parsed.transactions = parsed.transactions.map((t) => {
        const tx = { ...t };

        // categoryId: must match an available category id; if given as name, map to id; otherwise null
        if (tx.categoryId) {
            if (catById.has(tx.categoryId)) {
                // ok
            } else if (catByName.has(String(tx.categoryId).toLowerCase())) {
                tx.categoryId = catByName.get(String(tx.categoryId).toLowerCase()).id;
            } else {
                tx.categoryId = null;
            }
        }
        if (!tx.categoryId) {
            const expectedType = ['income', 'borrow'].includes(tx.type) ? 'income' : 'spend';
            const fallbackCategory = categories.find((category) => (
                category
                && category.id
                && category.type === expectedType
                && category.isEnable === true
            ));
            if (fallbackCategory) {
                tx.categoryId = fallbackCategory.id;
                tx.categoryConfidence = 'low';
            } else {
                tx.categoryConfidence = null;
            }
        } else if (!['high', 'medium', 'low'].includes(tx.categoryConfidence)) {
            tx.categoryConfidence = null;
        }

        let pmResolved = resolvePaymentMethod(tx.paymentMethod);
        const category = catById.get(tx.categoryId);
        const categoryName = category?.name;
        const categoryHabit = recentCategoryPaymentMethods[tx.categoryId]
            || recentCategoryPaymentMethods[categoryName]
            || recentCategoryPaymentMethods[String(categoryName || '').toLowerCase()];

        if (!pmResolved) {
            pmResolved = resolvePaymentMethod(categoryHabit)
                || resolvePaymentMethod(defaultPaymentMethod)
                || resolvePaymentMethod('upi');
            tx.inferredFields.paymentInferred = true;
        } else {
            tx.paymentMethodConfidence = tx.inferredFields.paymentInferred ? 'medium' : 'high';
        }
        tx.paymentMethod = pmResolved;
        if (!tx.paymentMethodConfidence) tx.paymentMethodConfidence = pmResolved ? 'medium' : null;

        return tx;
    });

    // Final validation after normalization
    if (!validateParsedResponse(parsed)) {
        const err = new Error('AI produced invalid structured output after normalization');
        err.code = 'INVALID_AI_OUTPUT';
        throw err;
    }

    parsed.tokenUsage = {
        inputTokens: Number.isFinite(interaction.usageMetadata?.promptTokenCount)
            ? interaction.usageMetadata.promptTokenCount
            : null,
        outputTokens: Number.isFinite(interaction.usageMetadata?.candidatesTokenCount)
            ? interaction.usageMetadata.candidatesTokenCount
            : null,
    };

    return parsed;
}

module.exports = { parseText };
