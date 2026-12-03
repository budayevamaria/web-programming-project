import mongoose from 'mongoose';

const historySchema = new mongoose.Schema(
  {
    message: { type: String, required: true, maxlength: 4000 },
    reply: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const specialistResultsSchema = new mongoose.Schema(
  {
    taskAnalysis: { type: String, default: '' },
    workloadCalculation: { type: String, default: '' },
    fairnessAnalysis: { type: String, default: '' },
    recommendations: { type: String, default: '' },
  },
  { _id: false }
);

const householdAnalysisSchema = new mongoose.Schema(
  {
    analysisId: { type: String, required: true, unique: true, index: true },
    specialistResults: {
      type: specialistResultsSchema,
      default: () => ({}),
    },
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true }
);

export const HouseholdAnalysis =
  mongoose.models.HouseholdAnalysis ||
  mongoose.model('HouseholdAnalysis', householdAnalysisSchema);
