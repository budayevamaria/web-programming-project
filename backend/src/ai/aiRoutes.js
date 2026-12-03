import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { run } from '@openai/agents';
import { randomUUID } from 'node:crypto';

import { homeSyncManager } from './homeSyncManager.js';
import { HouseholdAnalysis } from '../models/HouseholdAnalysis.js';
import { asyncH, HttpError } from '../middleware/errors.js';

const router = Router();

const messageSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  analysisId: z.string().uuid().optional(),
});

const aiLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

const toolMapping = {
  analyze_household_tasks: 'taskAnalysis',
  calculate_weekly_workload: 'workloadCalculation',
  analyze_workload_fairness: 'fairnessAnalysis',
  recommend_fair_distribution: 'recommendations',
};

router.get('/:analysisId', asyncH(async (req, res) => {
  const idValidation = z.string().uuid().safeParse(req.params.analysisId);
  if (!idValidation.success) throw new HttpError(400, 'Invalid analysis ID.');

  const saved = await HouseholdAnalysis.findOne({ analysisId: idValidation.data }).lean();
  if (!saved) throw new HttpError(404, 'Saved analysis was not found.');

  res.status(200).json({
    success: true,
    analysisId: saved.analysisId,
    specialistResults: saved.specialistResults,
    history: saved.history,
    updatedAt: saved.updatedAt,
  });
}));

router.post('/', aiLimit, asyncH(async (req, res) => {
  const validation = messageSchema.safeParse(req.body);

  if (!validation.success) {
    throw new HttpError(
      400,
      'Message is required and must not exceed 4000 characters.'
    );
  }

  if (!process.env.OPENAI_API_KEY) {
    throw new HttpError(503, 'AI service is not configured.');
  }

  const { message } = validation.data;
  const analysisId = validation.data.analysisId || randomUUID();
  const result = await run(homeSyncManager, message);

  const specialistResults = {
    taskAnalysis: '',
    workloadCalculation: '',
    fairnessAnalysis: '',
    recommendations: '',
  };

  for (const item of result.newItems || []) {
    if (item.type !== 'tool_call_output_item') continue;

    const rawItem = item.rawItem;
    const resultKey = toolMapping[rawItem?.name];

    if (resultKey && rawItem?.output?.type === 'text') {
      specialistResults[resultKey] = rawItem.output.text || '';
    }
  }

  await HouseholdAnalysis.findOneAndUpdate(
    { analysisId },
    {
      $set: { specialistResults },
      $push: {
        history: {
          message,
          reply: result.finalOutput || '',
          createdAt: new Date(),
        },
      },
    },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  );

  res.status(200).json({
    success: true,
    analysisId,
    reply: result.finalOutput,
    specialistResults,
  });
}));

export default router;
