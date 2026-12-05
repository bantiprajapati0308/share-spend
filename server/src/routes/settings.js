const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const {
    getDateRange,
    saveDateRange,
    getResponsePreferences,
    saveResponsePreferences,
} = require('../controllers/core/settingsController');

router.use(auth);

router.get('/date-range', getDateRange);
router.put('/date-range', saveDateRange);
router.get('/response-preferences', getResponsePreferences);
router.put('/response-preferences', saveResponsePreferences);

module.exports = router;
