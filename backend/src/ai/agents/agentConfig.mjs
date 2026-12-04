// Model used by every HomeSync agent. OPENAI_AGENTS_MODEL overrides OPENAI_MODEL.
export const agentModel = process.env.OPENAI_AGENTS_MODEL || process.env.OPENAI_MODEL || 'gpt-4o-mini';
