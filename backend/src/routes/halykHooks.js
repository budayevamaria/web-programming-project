/**
 * Public endpoint Halyk ePay calls after a payment (postLink and failurePostLink).
 * The body is NOT trusted: only the invoice id is taken from it, and the real status
 * comes from Halyk's status API. The secret in the URL keeps strangers out.
 */
const express = require('express');
const config = require('../config');
const { ah } = require('../middleware/errors');
const { verifyAndActivate } = require('../services/billing');

const router = express.Router();
router.use(express.urlencoded({ extended: false, limit: '20kb' }));

router.post(
  '/postlink',
  ah(async (req, res) => {
    if (req.query.s !== config.halyk.postlinkSecret) return res.status(403).end();
    const invoiceId = String(req.body?.invoiceId || req.body?.invoiceID || '');
    if (/^\d{6,15}$/.test(invoiceId)) {
      try {
        await verifyAndActivate(invoiceId);
      } catch (err) {
        console.error('[halyk] postlink verify failed:', err.message);
      }
    }
    return res.status(200).send('OK');
  })
);

module.exports = router;
