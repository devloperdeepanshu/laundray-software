const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { runConversationalAiAgent } = require('../utils/aiLlmAgent');

const router = express.Router();

// POST /api/agent/prompt
router.post('/prompt', requireAuth, async (req, res, next) => {
  try {
    const { prompt, context = null } = req.body || {};
    if (!prompt || !String(prompt).trim()) {
      return res.status(400).json({ message: 'Please enter a prompt for the AI Agent.' });
    }

    const trackingBaseUrl = req.headers.origin || process.env.CLIENT_URL || '';
    const result = await runConversationalAiAgent({
      prompt: String(prompt).trim(),
      admin: req.admin,
      context,
      trackingBaseUrl,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
