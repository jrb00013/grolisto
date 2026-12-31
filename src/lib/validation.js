import { z } from 'zod';
import { config } from './config.js';
import { isSafeId } from './ids.js';

const safeId = z
  .string()
  .trim()
  .refine(isSafeId, 'must contain only letters, numbers, _ or - (1-64 chars)');

const stringList = z.array(z.string().trim().min(1).max(80)).max(40);
const optionalZip = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9 -]{3,12}$/, 'invalid zip')
  .optional();

const workingMemorySchema = z
  .object({
    budget: z.number().finite().positive().max(100000).nullable().optional(),
    days: z.number().int().min(1).max(30).nullable().optional(),
    meals: z.array(z.enum(['breakfast', 'lunch', 'dinner', 'snack'])).max(4).optional(),
    allergies: stringList.optional(),
    likes: stringList.optional(),
    storeId: z.string().trim().max(64).nullable().optional(),
    zip: optionalZip,
    calorieGoal: z.number().finite().positive().max(20000).nullable().optional(),
    notes: z.string().max(2000).optional(),
    activePlan: z.unknown().optional(),
  })
  .strict();

export const planSchema = z.object({
  budget: z.number().finite().positive().max(100000),
  days: z.number().int().min(1).max(30),
  meals: z.array(z.enum(['breakfast', 'lunch', 'dinner', 'snack'])).min(1).max(4),
  allergies: stringList.default([]),
  likes: stringList.default([]),
  storeId: z.string().trim().min(1).max(64).optional(),
  zip: optionalZip,
  notes: z.string().max(2000).default(''),
  userId: safeId.default('default'),
});

export const storesQuerySchema = z.object({
  zip: optionalZip,
  lat: z.coerce.number().finite().min(-90).max(90).optional(),
  lng: z.coerce.number().finite().min(-180).max(180).optional(),
  radiusMiles: z.coerce.number().finite().positive().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export const storesCompareSchema = z.object({
  storeIds: z.array(z.string().trim().min(1).max(64)).max(10).optional(),
  zip: optionalZip,
  lat: z.coerce.number().finite().min(-90).max(90).optional(),
  lng: z.coerce.number().finite().min(-180).max(180).optional(),
  ingredients: z.array(z.union([z.string().trim().min(1).max(80), z.record(z.unknown())])).max(120).default([]),
});

export const sessionCreateSchema = z.object({
  userId: safeId.optional(),
  title: z.string().trim().min(1).max(120).optional(),
  workingMemory: workingMemorySchema.optional(),
  context: workingMemorySchema.optional(),
  messages: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().max(config.chatMaxMessageChars),
  })).max(50).optional(),
  content: z.string().max(config.chatMaxMessageChars).optional(),
  message: z.string().max(config.chatMaxMessageChars).optional(),
  feedback: z.object({
    recipeId: z.string().max(120).optional(),
    tags: stringList.optional(),
    liked: z.boolean().optional(),
  }).optional(),
});

export const sessionPatchSchema = z.object({
  userId: safeId.optional(),
  workingMemory: workingMemorySchema.optional(),
  context: workingMemorySchema.optional(),
}).refine((v) => v.workingMemory || v.context || v.userId, {
  message: 'workingMemory, context, or userId required',
});

export const chatMessageSchema = z.object({
  userId: safeId.optional(),
  content: z.string().max(config.chatMaxMessageChars).optional(),
  message: z.string().max(config.chatMaxMessageChars).optional(),
  workingMemory: workingMemorySchema.optional(),
  context: workingMemorySchema.optional(),
  feedback: z.object({
    recipeId: z.string().max(120).optional(),
    tags: stringList.optional(),
    liked: z.boolean().optional(),
  }).optional(),
});

export const prefsWriteSchema = z
  .object({
    likes: stringList.optional(),
    dislikes: stringList.optional(),
    allergies: stringList.optional(),
    taste: z.record(z.number().finite().min(-10).max(10)).optional(),
    recentRecipeIds: stringList.optional(),
    weeklyHistory: z.array(z.record(z.unknown())).max(24).optional(),
    staplesCookedWell: stringList.optional(),
    cookingStyle: z.record(z.unknown()).optional(),
    profile: z.record(z.unknown()).optional(),
    memoryBlurb: z.string().max(4000).optional(),
    seededFrom: z.string().max(200).nullable().optional(),
  })
  .strict();

export const signupSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(200),
  name: z.string().trim().min(1).max(80).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(200),
});

export const profilePatchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  zip: z.string().trim().max(20).optional(),
  calorieGoal: z.number().int().min(500).max(20000).optional(),
  weeklyBudget: z.number().finite().positive().max(100000).optional(),
  goal: z.enum(['lose', 'maintain', 'gain']).optional(),
  activity: z.enum(['low', 'moderate', 'high']).optional(),
  allergies: stringList.optional(),
  likes: stringList.optional(),
  profile: z.record(z.unknown()).optional(),
});

export const safeIdParam = safeId;
