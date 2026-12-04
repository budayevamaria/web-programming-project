
import express from 'express';
import { config } from '../config.js';

const router = express.Router();

async function callMlService(endpoint, body) {
  const response = await fetch(`${config.mlServiceUrl}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.detail || data.error || 'ML service error');
  }

  return data;
}

// Classify invisible household work
router.post('/classify', async (req, res) => {
  try {
    const result = await callMlService('/classify', req.body);
    res.json({ success: true, result });
  } catch (error) {
    res.status(502).json({ success: false, error: error.message });
  }
});

// Estimate task duration
router.post('/estimate', async (req, res) => {
  try {
    const result = await callMlService('/estimate', req.body);
    res.json({ success: true, result });
  } catch (error) {
    res.status(502).json({ success: false, error: error.message });
  }
});

export default router;
