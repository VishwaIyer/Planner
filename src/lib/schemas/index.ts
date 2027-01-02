import { z } from 'zod';

// ============================================================================
// Common Primitives
// ============================================================================

export const IsoDateTimeSchema = z.string().min(1);
export const DateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');
export const MonthKeySchema = z.string().regex(/^\d{4}-\d{2}$/, 'Expected YYYY-MM');
export const CurrencySchema = z.enum(['EUR', 'INR']);
export const EnergySchema = z.enum(['deep', 'light']);

export const EntityTypeSchema = z.enum([
  'task',
  'goal',
  'course',
  'guide',
  'paper',
  'link',
  'content',
  'client',
  'career',
  'proof',
  'budget_entry',
  'chess_mistake',
  'agent_mission',
]);
export type EntityType = z.infer<typeof EntityTypeSchema>;

// ============================================================================
// Goals & Fixed Points
// ============================================================================

export const GoalSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  shortTag: z.string().min(1),
  evidence: z.string().default(''),
  priority: z.number().int().min(1),
  weeklyTargetHours: z.number().min(0).max(80).default(5),
  archived: z.boolean().default(false),
});
export type Goal = z.infer<typeof GoalSchema>;

export const FixedPointSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  dateKey: DateKeySchema.nullable().default(null),
  displayDate: z.string().min(1),
  category: z.enum(['contest', 'hackathon', 'academic', 'milestone']).default('milestone'),
  notes: z.string().default(''),
});
export type FixedPoint = z.infer<typeof FixedPointSchema>;

// ============================================================================
// Settings
// ============================================================================

export const PlannerWeightsSchema = z.object({
  goalPriority: z.number().min(0).max(10).default(3),
  dueUrgency: z.number().min(0).max(10).default(3),
  goalNeglect: z.number().min(0).max(10).default(2.5),
  courseOrder: z.number().min(0).max(10).default(1.5),
  rolloverBoost: z.number().min(0).max(10).default(2),
});
export type PlannerWeights = z.infer<typeof PlannerWeightsSchema>;

export const WeekdayCapacitiesSchema = z.tuple([
  z.number().int().min(0).max(960), // Mon
  z.number().int().min(0).max(960), // Tue
  z.number().int().min(0).max(960), // Wed
  z.number().int().min(0).max(960), // Thu
  z.number().int().min(0).max(960), // Fri
  z.number().int().min(0).max(960), // Sat
  z.number().int().min(0).max(960), // Sun
]);
export type WeekdayCapacities = z.infer<typeof WeekdayCapacitiesSchema>;

export const SettingsSchema = z.object({
  ownerName: z.string().default('Vishwa'),
  timezone: z.string().default('Europe/Dublin'),
  weekdayCapacitiesMinutes: WeekdayCapacitiesSchema.default([360, 360, 360, 360, 360, 480, 480]),
  plannerWeights: PlannerWeightsSchema.default({}),
  todayLayout: z.enum(['dashboard', 'stage', 'split']).default('dashboard'),
  dashboardHeading: z.string().max(60).default('Veni Vidi Vici'),
  dashboardBackground: z.enum(['sunrise', 'art', 'sunset', 'custom', 'plain']).default('sunrise'),
  customBackgroundUrl: z.string().default(''),
  hideBudgetAmounts: z.boolean().default(false),
  defaultEurInrRate: z.number().positive().default(90),
  lichessUsername: z.string().default(''),
  chessComUsername: z.string().default(''),
  midnightCutEnabled: z.boolean().default(true),
  firebaseSyncEnabled: z.boolean().default(false),
});
export type Settings = z.infer<typeof SettingsSchema>;

// ============================================================================
// Tasks, Daily Plans, Time Logs & Inbox
// ============================================================================

export const TaskStatusSchema = z.enum(['pool', 'week', 'today', 'doing', 'done', 'dropped']);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const SubtaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  done: z.boolean().default(false),
});
export type Subtask = z.infer<typeof SubtaskSchema>;

export const TaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  goalId: z.string().nullable().default(null),
  /** Set when the task belongs to a course; null for your own tasks. */
  courseId: z.string().nullable().default(null),
  sectionId: z.string().nullable().default(null),
  courseOrder: z.number().int().nullable().default(null),
  /** Whole courses are allowed; a day gets one session of them (see dayPlan). */
  estimateMinutes: z.number().int().min(5).max(30_000).default(45),
  /** True when the time is a guess, not from the source document. */
  estimated: z.boolean().default(false),
  difficulty: z.enum(['easy', 'medium', 'hard']).nullable().default(null),
  topic: z.string().default(''),
  actualMinutes: z.number().int().min(0).default(0),
  energy: EnergySchema.default('deep'),
  dueDateKey: DateKeySchema.nullable().default(null),
  status: TaskStatusSchema.default('pool'),
  subtasks: z.array(SubtaskSchema).default([]),
  notes: z.string().default(''),
  links: z.array(z.string()).default([]),
  rolloverCount: z.number().int().min(0).default(0),
  rolloverBlocked: z.boolean().default(false),
  doFirstDateKey: DateKeySchema.nullable().default(null),
  droppedReason: z.string().nullable().default(null),
  assignedAgentId: z.string().nullable().default(null),
  isTopThree: z.boolean().default(false),
  tags: z.array(z.string()).default([]),
  createdAt: IsoDateTimeSchema,
  completedAt: IsoDateTimeSchema.nullable().default(null),
  updatedAt: IsoDateTimeSchema,
});
export type Task = z.infer<typeof TaskSchema>;

export const CommitmentSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  startTime: z.string().default('09:00'),
  durationMinutes: z.number().int().min(5).max(720),
});
export type Commitment = z.infer<typeof CommitmentSchema>;

export const PlannedBlockSchema = z.object({
  taskId: z.string().min(1),
  startTime: z.string().default('09:00'),
  durationMinutes: z.number().int().min(5).max(480),
  isTopThree: z.boolean().default(false),
  reason: z.string().default(''),
  score: z.number().default(0),
});
export type PlannedBlock = z.infer<typeof PlannedBlockSchema>;

export const DailyPlanSchema = z.object({
  dateKey: DateKeySchema,
  approved: z.boolean().default(false),
  capacityMinutes: z.number().int().min(0).max(960),
  commitments: z.array(CommitmentSchema).default([]),
  blocks: z.array(PlannedBlockSchema).default([]),
  completedBlockIds: z.array(z.string()).default([]),
  reflection: z.string().default(''),
  generatedAt: IsoDateTimeSchema,
});
export type DailyPlan = z.infer<typeof DailyPlanSchema>;

export const TimeLogSchema = z.object({
  id: z.string().min(1),
  taskId: z.string().nullable().default(null),
  goalId: z.string().nullable().default(null),
  dateKey: DateKeySchema,
  startedAt: IsoDateTimeSchema,
  endedAt: IsoDateTimeSchema,
  durationMinutes: z.number().int().min(1),
  note: z.string().default(''),
});
export type TimeLog = z.infer<typeof TimeLogSchema>;

export const InboxItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().default(''),
  text: z.string().default(''),
  url: z.string().default(''),
  source: z.enum(['capture', 'share', 'agent']).default('capture'),
  createdAt: IsoDateTimeSchema,
  triagedTo: z
    .object({
      entityType: EntityTypeSchema,
      entityId: z.string(),
    })
    .nullable()
    .default(null),
});
export type InboxItem = z.infer<typeof InboxItemSchema>;

// ============================================================================
// Learn: Courses, Guides, Papers, Tech Links
// ============================================================================

export const CourseSectionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  order: z.number().int().min(0),
});
export type CourseSection = z.infer<typeof CourseSectionSchema>;

/** A course only names its sections. Everything to do in it is a task with this course's id. */
export const CourseSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  goalId: z.string().nullable().default(null),
  category: z.enum(['ai', 'dsa', 'tuf', 'backend', 'content', 'chess', 'other']).default('ai'),
  driveUrl: z.string().default(''),
  sourceFile: z.string().default(''),
  sections: z.array(CourseSectionSchema).default([]),
  notes: z.string().default(''),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type Course = z.infer<typeof CourseSchema>;

export const GuideSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  topic: z.string().default(''),
  tags: z.array(z.string()).default([]),
  driveUrl: z.string().default(''),
  /** Name of a document in this laptop's `library` folder. */
  file: z.string().default(''),
  summary: z.string().default(''),
  lastOpenedAt: IsoDateTimeSchema.nullable().default(null),
  createdAt: IsoDateTimeSchema,
});
export type Guide = z.infer<typeof GuideSchema>;

export const PaperStageSchema = z.enum([
  'to_read',
  'skimming',
  'reading',
  'understood',
  'implemented',
  'drafting',
  'submitted',
]);
export type PaperStage = z.infer<typeof PaperStageSchema>;

export const PaperFiveLineNoteSchema = z.object({
  problem: z.string().default(''),
  idea: z.string().default(''),
  evidence: z.string().default(''),
  weakness: z.string().default(''),
  howToUse: z.string().default(''),
});
export type PaperFiveLineNote = z.infer<typeof PaperFiveLineNoteSchema>;

export const PaperSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  authors: z.array(z.string()).default([]),
  year: z.number().int().nullable().default(null),
  venue: z.string().default(''),
  sourceType: z.enum(['reading', 'draft']).default('reading'),
  arxivId: z.string().default(''),
  doi: z.string().default(''),
  url: z.string().default(''),
  abstract: z.string().default(''),
  stage: PaperStageSchema.default('to_read'),
  fiveLineNote: PaperFiveLineNoteSchema.default({}),
  recallSchedule: z
    .object({
      day3: DateKeySchema.nullable().default(null),
      day14: DateKeySchema.nullable().default(null),
      day45: DateKeySchema.nullable().default(null),
    })
    .default({}),
  recallCompleted: z
    .object({
      day3: z.boolean().default(false),
      day14: z.boolean().default(false),
      day45: z.boolean().default(false),
    })
    .default({}),
  draftNotes: z.string().default(''),
  tags: z.array(z.string()).default([]),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type Paper = z.infer<typeof PaperSchema>;

export const TechLinkSchema = z.object({
  id: z.string().min(1),
  url: z.string().url(),
  title: z.string().min(1),
  faviconUrl: z.string().default(''),
  domain: z.string().default(''),
  tags: z.array(z.string()).default([]),
  reason: z.string().default(''),
  readState: z.enum(['unread', 'reading', 'read']).default('unread'),
  addedAt: IsoDateTimeSchema,
  lastSurfacedAt: IsoDateTimeSchema.nullable().default(null),
});
export type TechLink = z.infer<typeof TechLinkSchema>;

// ============================================================================
// Body: Workout Templates & Fitness Logs (MUST start empty)
// ============================================================================

export const WorkoutSessionTypeSchema = z.enum([
  'strength',
  'run',
  'intervals',
  'conditioning',
  'mobility',
  'rest',
]);
export type WorkoutSessionType = z.infer<typeof WorkoutSessionTypeSchema>;

export const ExercisePrescriptionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  sets: z.number().int().min(1).default(3),
  reps: z.string().default('8-10'),
  targetLoadKg: z.number().min(0).nullable().default(null),
  notes: z.string().default(''),
});
export type ExercisePrescription = z.infer<typeof ExercisePrescriptionSchema>;

export const WorkoutTemplateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  weekday: z.number().int().min(0).max(6), // 0 = Mon ... 6 = Sun
  sessionType: WorkoutSessionTypeSchema,
  targetMinutes: z.number().int().min(0).max(300).default(60),
  intensity: z.enum(['easy', 'moderate', 'hard']).default('moderate'),
  isHardLeg: z.boolean().default(false),
  isHardRun: z.boolean().default(false),
  exercises: z.array(ExercisePrescriptionSchema).default([]),
  notes: z.string().default(''),
});
export type WorkoutTemplate = z.infer<typeof WorkoutTemplateSchema>;

export const LiftLogSchema = z.object({
  id: z.string().min(1),
  exercise: z.string().min(1),
  sets: z.number().int().min(1),
  reps: z.number().int().min(1),
  loadKg: z.number().min(0),
});
export type LiftLog = z.infer<typeof LiftLogSchema>;

export const RunLogSchema = z.object({
  distanceKm: z.number().min(0),
  durationSeconds: z.number().int().min(0),
  paceSecPerKm: z.number().min(0).nullable().default(null),
});
export type RunLog = z.infer<typeof RunLogSchema>;

export const FitnessLogSchema = z.object({
  id: z.string().min(1),
  dateKey: DateKeySchema,
  templateId: z.string().nullable().default(null),
  sessionType: WorkoutSessionTypeSchema,
  title: z.string().min(1),
  durationMinutes: z.number().int().min(0).max(480),
  intensity: z.enum(['easy', 'moderate', 'hard']).default('moderate'),
  isHardLeg: z.boolean().default(false),
  isHardRun: z.boolean().default(false),
  lifts: z.array(LiftLogSchema).default([]),
  run: RunLogSchema.nullable().default(null),
  sleepHours: z.number().min(0).max(24).nullable().default(null),
  feeling: z.number().int().min(1).max(5).nullable().default(null),
  notes: z.string().default(''),
  createdAt: IsoDateTimeSchema,
});
export type FitnessLog = z.infer<typeof FitnessLogSchema>;

// ============================================================================
// Body: Habits & Food (MUST start empty)
// ============================================================================

export const HabitSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(80),
  weekdays: z.array(z.number().int().min(0).max(6)).default([0, 1, 2, 3, 4, 5, 6]), // 0 = Mon
  archived: z.boolean().default(false),
  createdAt: IsoDateTimeSchema,
});
export type Habit = z.infer<typeof HabitSchema>;

/** A log's existence means the habit was done that day. */
export const HabitLogSchema = z.object({
  id: z.string().min(1),
  habitId: z.string().min(1),
  dateKey: DateKeySchema,
});
export type HabitLog = z.infer<typeof HabitLogSchema>;

export const MealSlotSchema = z.enum(['breakfast', 'lunch', 'snack', 'dinner']);
export type MealSlot = z.infer<typeof MealSlotSchema>;

export const MealPlanItemSchema = z.object({
  id: z.string().min(1),
  weekday: z.number().int().min(0).max(6), // 0 = Mon ... 6 = Sun
  slot: MealSlotSchema,
  title: z.string().min(1),
  details: z.string().default(''),
  kcal: z.number().int().min(0).max(10000).nullable().default(null),
  proteinG: z.number().int().min(0).max(1000).nullable().default(null),
  /** What to call it when "Breakfast" or "Snack" isn't enough, such as "Before training". */
  label: z.string().optional(),
  order: z.number().optional(),
  /** Food weeks it belongs to. Left out means every week. */
  weeks: z.array(z.number().int().min(1)).optional(),
  /** Set when the meal came with a training plan. */
  programmeId: z.string().optional(),
});
export type MealPlanItem = z.infer<typeof MealPlanItemSchema>;

export const FoodLogSchema = z.object({
  id: z.string().min(1),
  dateKey: DateKeySchema,
  slot: MealSlotSchema,
  title: z.string().min(1),
  kcal: z.number().int().min(0).max(10000).nullable().default(null),
  proteinG: z.number().int().min(0).max(1000).nullable().default(null),
  planItemId: z.string().nullable().default(null),
  createdAt: IsoDateTimeSchema,
});
export type FoodLog = z.infer<typeof FoodLogSchema>;

// ============================================================================
// Body: a training plan with its tests, food and shopping (MUST start empty)
// ============================================================================

/** One line of advice. The lead is shown brighter than the rest. */
const AdviceSchema = z.object({ lead: z.string().default(''), text: z.string().min(1) });
const AdviceGroupSchema = z.object({
  title: z.string().min(1),
  /** True for advice about when to stop and get help. */
  urgent: z.boolean().default(false),
  items: z.array(AdviceSchema).min(1),
});
export type AdviceGroup = z.infer<typeof AdviceGroupSchema>;
const AdviceSectionSchema = z.object({
  title: z.string().min(1),
  intro: z.string().default(''),
  groups: z.array(AdviceGroupSchema),
  note: z.string().default(''),
});
export type AdviceSection = z.infer<typeof AdviceSectionSchema>;

export const ProgrammeMoveSchema = z.object({
  /** Weights are saved under this key, so each version of a lift has its own. */
  key: z.string().min(1),
  name: z.string().min(1),
  /** One entry for every week, one for each phase, or a single one for the whole plan. */
  sets: z.array(z.string()).min(1),
  cue: z.array(z.string()).min(1),
  swap: z.string().default(''),
  weighed: z.boolean().default(false),
  fromWeek: z.number().int().min(1).default(1),
  toWeek: z.number().int().min(1).default(99),
});
export type ProgrammeMove = z.infer<typeof ProgrammeMoveSchema>;

export const ProgrammeDaySchema = z.object({
  name: z.string().min(1),
  shortName: z.string().min(1),
  sessionType: WorkoutSessionTypeSchema,
  place: z.string().default(''),
  time: z.string().default(''),
  minutes: z.number().int().min(0).max(300),
  intensity: z.enum(['easy', 'moderate', 'hard']).default('moderate'),
  isHardLeg: z.boolean().default(false),
  isHardRun: z.boolean().default(false),
  note: z.string().default(''),
  /** Extra notes for single weeks, by week number. */
  weekNotes: z.record(z.string(), z.string()).default({}),
  /** In lighter weeks every move has one set fewer. */
  dropsASet: z.boolean().default(false),
  moves: z.array(ProgrammeMoveSchema),
});
export type ProgrammeDay = z.infer<typeof ProgrammeDaySchema>;

const ShopItemSchema = z.object({ name: z.string().min(1), cents: z.number().int().min(0), estimate: z.boolean().default(false) });

export const ProgrammeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  title: z.string().min(1),
  intro: z.string().default(''),
  /** The original document in the library folder. */
  sourceFile: z.string().default(''),
  startKey: DateKeySchema,
  phases: z.array(z.object({ name: z.string().min(1), fromWeek: z.number().int().min(1) })).min(1),
  lighterWeeks: z.array(z.number().int().min(1)).default([]),
  /** Monday to Sunday. */
  days: z.array(ProgrammeDaySchema).length(7),
  run: z.object({
    title: z.string().min(1),
    intro: z.string().default(''),
    note: z.string().default(''),
    /** Longest non-stop jog each week. Its length is the length of the plan. */
    minutes: z.array(z.number().min(0)).min(1),
  }),
  tests: z.object({
    title: z.string().min(1),
    intro: z.string().default(''),
    note: z.string().default(''),
    /** 0 is the day before the plan starts. */
    weeks: z.array(z.number().int().min(0)).min(1),
    items: z.array(z.object({ key: z.string().min(1), label: z.string().min(1), guess: z.string().default('') })),
  }),
  guide: z.array(AdviceSectionSchema),
  food: z.object({
    title: z.string().min(1),
    intro: z.string().default(''),
    kcal: z.number().int().min(0),
    proteinG: z.number().int().min(0),
    meals: z.array(MealPlanItemSchema.omit({ id: true, programmeId: true })),
    /** Cooking jobs by weekday, 0 = Monday. */
    cookDays: z.array(z.object({ weekday: z.number().int().min(0).max(6), text: z.string().min(1) })).default([]),
    groups: z.array(AdviceGroupSchema),
  }),
  shop: z.object({
    title: z.string().min(1),
    intro: z.string().default(''),
    note: z.string().default(''),
    everyWeek: z.array(ShopItemSchema),
    /** These take turns: the first list is for week 1, the second for week 2, and round again. */
    lists: z.array(z.array(ShopItemSchema)).min(1),
  }),
});
export type Programme = z.infer<typeof ProgrammeSchema>;

export const TrainingPlanSchema = z.object({
  programme: ProgrammeSchema,
  startKey: DateKeySchema,
  /** Weeks done again, one entry for each repeat. */
  repeatedWeeks: z.array(z.number().int().min(1)).default([]),
  /** Last weight used in kg, by move key. */
  loads: z.record(z.string(), z.number().min(0)).default({}),
  /** Results by `${test key}|${which test}`. */
  tests: z.record(z.string(), z.number().min(0)).default({}),
  /** Bought items as `${Monday of that week}|${item name}`. */
  bought: z.array(z.string()).default([]),
});
export type TrainingPlan = z.infer<typeof TrainingPlanSchema>;

// ============================================================================
// Dashboard: Quick links & course platforms
// ============================================================================

const OptionalHttpUrlSchema = z
  .string()
  .refine((v) => v === '' || /^https?:\/\//i.test(v), 'Use a full http(s) link')
  .default('');

export const QuickLinkSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).max(60),
  url: OptionalHttpUrlSchema,
  group: z.enum(['content', 'assistant', 'notion', 'coding']),
});
export type QuickLink = z.infer<typeof QuickLinkSchema>;

export const CourseTrackSchema = z.object({
  id: z.string().min(1),
  platform: z.string().min(1).max(60),
  url: OptionalHttpUrlSchema,
  currentCourse: z.string().default(''),
  courseUrl: OptionalHttpUrlSchema,
  progress: z.number().int().min(0).max(100).default(0),
});
export type CourseTrack = z.infer<typeof CourseTrackSchema>;

// ============================================================================
// Create: Content Studio, Clients (Startup/AI Consulting/Video), Career & Proof Map
// ============================================================================

export const ContentStageSchema = z.enum([
  'idea',
  'script',
  'shoot',
  'edit',
  'scheduled',
  'published',
]);
export type ContentStage = z.infer<typeof ContentStageSchema>;

export const ContentItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  pillar: z.enum(['tech', 'lifestyle']).default('tech'),
  stage: ContentStageSchema.default('idea'),
  hook: z.string().default(''),
  format: z.enum(['long_video', 'short_reel', 'post', 'thread', 'article', 'case_study']).default('short_reel'),
  platforms: z.array(z.string()).default([]),
  script: z.string().default(''),
  shotList: z.string().default(''),
  driveUrl: z.string().default(''),
  publishDateKey: DateKeySchema.nullable().default(null),
  result: z.string().default(''),
  parentContentId: z.string().nullable().default(null),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type ContentItem = z.infer<typeof ContentItemSchema>;

export const ClientStageSchema = z.enum([
  'lead',
  'contacted',
  'call_booked',
  'proposal',
  'active',
  'done',
]);
export type ClientStage = z.infer<typeof ClientStageSchema>;

export const ClientInvoiceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  amountMinor: z.number().int().min(0),
  currency: CurrencySchema.default('EUR'),
  fxRateToEur: z.number().positive().default(1),
  paid: z.boolean().default(false),
  paidDateKey: DateKeySchema.nullable().default(null),
  syncedBudgetEntryId: z.string().nullable().default(null),
});
export type ClientInvoice = z.infer<typeof ClientInvoiceSchema>;

export const ClientProjectSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  weeklyFeeMinor: z.number().int().min(0).default(0),
  currency: CurrencySchema.default('EUR'),
  invoices: z.array(ClientInvoiceSchema).default([]),
});
export type ClientProject = z.infer<typeof ClientProjectSchema>;

export const ClientSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  company: z.string().default(''),
  serviceType: z
    .enum(['ai_consulting', 'video_editing', 'startup', 'brand_content'])
    .default('ai_consulting'),
  stage: ClientStageSchema.default('lead'),
  nextAction: z.string().default(''),
  nextActionDateKey: DateKeySchema.nullable().default(null),
  contactInfo: z.string().default(''),
  notes: z.string().default(''),
  projects: z.array(ClientProjectSchema).default([]),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type Client = z.infer<typeof ClientSchema>;

export const CareerStageSchema = z.enum([
  'target',
  'applied',
  'screen',
  'interview',
  'offer',
  'rejected',
  'withdrawn',
]);
export type CareerStage = z.infer<typeof CareerStageSchema>;

export const CareerContactSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.string().default(''),
  lastContactDateKey: DateKeySchema.nullable().default(null),
  followUpDateKey: DateKeySchema.nullable().default(null),
  notes: z.string().default(''),
});
export type CareerContact = z.infer<typeof CareerContactSchema>;

export const CareerApplicationSchema = z.object({
  id: z.string().min(1),
  company: z.string().min(1),
  role: z.string().min(1),
  location: z.string().default('Ireland'),
  compensationRange: z.string().default('EUR 100k+'),
  stage: CareerStageSchema.default('target'),
  url: z.string().default(''),
  notes: z.string().default(''),
  interviewNotes: z.string().default(''),
  appliedDateKey: DateKeySchema.nullable().default(null),
  nextFollowUpDateKey: DateKeySchema.nullable().default(null),
  contacts: z.array(CareerContactSchema).default([]),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type CareerApplication = z.infer<typeof CareerApplicationSchema>;

export const ProofMapItemSchema = z.object({
  id: z.string().min(1),
  skill: z.string().min(1),
  category: z.string().default('AI / ML'),
  evidenceTitle: z.string().default(''),
  evidenceType: z.enum(['project', 'certificate', 'post', 'paper', 'client', 'none']).default('none'),
  evidenceUrl: z.string().default(''),
  status: z.enum(['gap', 'in_progress', 'proven']).default('gap'),
  notes: z.string().default(''),
});
export type ProofMapItem = z.infer<typeof ProofMapItemSchema>;

// ============================================================================
// Money: Budget (Integer minor units ONLY; starts empty)
// ============================================================================

export const BudgetCategoryGroupSchema = z.enum(['fixed', 'flexible', 'savings']);
export type BudgetCategoryGroup = z.infer<typeof BudgetCategoryGroupSchema>;

export const BudgetCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  group: BudgetCategoryGroupSchema,
  plannedMinorEur: z.number().int().min(0),
});
export type BudgetCategory = z.infer<typeof BudgetCategorySchema>;

export const MonthCloseSummarySchema = z.object({
  inMinorEur: z.number().int(),
  outMinorEur: z.number().int(),
  keptMinorEur: z.number().int(),
  biggestChange: z.string().default(''),
  nextMonthDecision: z.string().default(''),
  closedAt: IsoDateTimeSchema,
});
export type MonthCloseSummary = z.infer<typeof MonthCloseSummarySchema>;

export const BudgetMonthSchema = z.object({
  monthKey: MonthKeySchema,
  incomePlannedMinorEur: z.number().int().min(0).default(0),
  categories: z.array(BudgetCategorySchema).default([]),
  closed: z.boolean().default(false),
  closeSummary: MonthCloseSummarySchema.nullable().default(null),
});
export type BudgetMonth = z.infer<typeof BudgetMonthSchema>;

export const BudgetEntrySchema = z.object({
  id: z.string().min(1),
  monthKey: MonthKeySchema,
  dateKey: DateKeySchema,
  kind: z.enum(['income', 'expense', 'savings']),
  category: z.string().min(1),
  description: z.string().default(''),
  amountMinorEur: z.number().int().min(0),
  originalAmountMinor: z.number().int().min(0),
  originalCurrency: CurrencySchema.default('EUR'),
  fxRateToEur: z.number().positive().default(1),
  dedupeHash: z.string().nullable().default(null),
  sourceClientInvoiceId: z.string().nullable().default(null),
  createdAt: IsoDateTimeSchema,
});
export type BudgetEntry = z.infer<typeof BudgetEntrySchema>;

export const BudgetSubscriptionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  amountMinorEur: z.number().int().min(0),
  billingCycle: z.enum(['monthly', 'quarterly', 'yearly']).default('monthly'),
  renewalDateKey: DateKeySchema,
  lastUsedDateKey: DateKeySchema.nullable().default(null),
  active: z.boolean().default(true),
  notes: z.string().default(''),
});
export type BudgetSubscription = z.infer<typeof BudgetSubscriptionSchema>;

export const BudgetGoalSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(['savings', 'repayment']).default('savings'),
  targetMinorEur: z.number().int().min(1),
  currentMinorEur: z.number().int().min(0).default(0),
  monthlyPaceMinorEur: z.number().int().min(0).default(0),
  notes: z.string().default(''),
});
export type BudgetGoal = z.infer<typeof BudgetGoalSchema>;

// ============================================================================
// Play: Chess
// ============================================================================

export const ChessRatingSchema = z.object({
  id: z.string().min(1),
  dateKey: DateKeySchema,
  platform: z.enum(['lichess', 'chesscom', 'fide', 'manual']).default('lichess'),
  timeControl: z.enum(['bullet', 'blitz', 'rapid', 'classical']).default('rapid'),
  rating: z.number().int().min(100).max(3500),
});
export type ChessRating = z.infer<typeof ChessRatingSchema>;

export const ChessTrainingLogSchema = z.object({
  id: z.string().min(1),
  dateKey: DateKeySchema,
  type: z.enum(['tactics', 'endgames', 'openings', 'games', 'analysis']),
  durationMinutes: z.number().int().min(1).max(480),
  notes: z.string().default(''),
});
export type ChessTrainingLog = z.infer<typeof ChessTrainingLogSchema>;

export const ChessMistakeSchema = z.object({
  id: z.string().min(1),
  fen: z.string().min(1),
  sideToMove: z.enum(['w', 'b']).default('w'),
  playedMove: z.string().default(''),
  bestMove: z.string().min(1),
  theme: z.string().default(''),
  notes: z.string().default(''),
  intervalDays: z.number().int().min(1).default(1),
  easeFactor: z.number().min(1.3).max(3.5).default(2.5),
  repetitions: z.number().int().min(0).default(0),
  nextReviewDateKey: DateKeySchema,
  lastReviewedAt: IsoDateTimeSchema.nullable().default(null),
  createdAt: IsoDateTimeSchema,
});
export type ChessMistake = z.infer<typeof ChessMistakeSchema>;

export const ChessDriveLinkSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  url: z.string().url(),
});
export type ChessDriveLink = z.infer<typeof ChessDriveLinkSchema>;

// ============================================================================
// Command: Agents, Recipes & Mission Board
// ============================================================================

export const AgentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  strengths: z.string().default(''),
  url: z.string().default(''),
  color: z.string().default('#FF7A1A'),
  notes: z.string().default(''),
});
export type Agent = z.infer<typeof AgentSchema>;

export const AgentRecipeCategorySchema = z.enum([
  'learning',
  'dsa',
  'content',
  'clients',
  'startup',
  'career',
  'papers',
  'chess',
  'planning',
]);
export type AgentRecipeCategory = z.infer<typeof AgentRecipeCategorySchema>;

export const AgentRecipeSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  category: AgentRecipeCategorySchema,
  description: z.string().default(''),
  recommendedAgentId: z.string().min(1),
  promptTemplate: z.string().min(1),
  variables: z.array(z.string()).default([]),
  allowBudgetContext: z.boolean().default(false),
});
export type AgentRecipe = z.infer<typeof AgentRecipeSchema>;

export const AgentMissionStageSchema = z.enum(['ready', 'sent', 'reply_in', 'reviewed']);
export type AgentMissionStage = z.infer<typeof AgentMissionStageSchema>;

export const AgentReplyPayloadSchema = z.object({
  summary: z.string().optional(),
  tasks: z
    .array(
      z.object({
        title: z.string().min(1),
        estimateMinutes: z.number().int().min(5).max(480).default(45),
        energy: EnergySchema.default('deep'),
        goalId: z.string().nullable().optional(),
        notes: z.string().optional(),
      })
    )
    .default([]),
  contentIdeas: z
    .array(
      z.object({
        title: z.string().min(1),
        pillar: z.enum(['tech', 'lifestyle']).default('tech'),
        hook: z.string().default(''),
        format: z
          .enum(['long_video', 'short_reel', 'post', 'thread', 'article', 'case_study'])
          .default('short_reel'),
      })
    )
    .default([]),
  notes: z
    .array(
      z.object({
        title: z.string().min(1),
        body: z.string().default(''),
      })
    )
    .default([]),
});
export type AgentReplyPayload = z.infer<typeof AgentReplyPayloadSchema>;

export const AgentMissionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  recipeId: z.string().nullable().default(null),
  agentId: z.string().min(1),
  stage: AgentMissionStageSchema.default('ready'),
  promptText: z.string().default(''),
  includeBudget: z.boolean().default(false),
  rawReply: z.string().default(''),
  parsedReply: AgentReplyPayloadSchema.nullable().default(null),
  sentAt: IsoDateTimeSchema.nullable().default(null),
  replyReceivedAt: IsoDateTimeSchema.nullable().default(null),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type AgentMission = z.infer<typeof AgentMissionSchema>;

// ============================================================================
// Film: Weekly Reviews, Quarter Goals & Backlinks
// ============================================================================

export const WeeklyReviewSchema = z.object({
  id: z.string().min(1),
  weekStartKey: DateKeySchema,
  wins: z.string().default(''),
  slipped: z.string().default(''),
  neglectedGoalId: z.string().nullable().default(null),
  nextWeekPriorities: z.array(z.string()).default([]),
  plannedMinutes: z.number().int().min(0).default(0),
  actualMinutes: z.number().int().min(0).default(0),
  monthCloseDecision: z.string().default(''),
  completedAt: IsoDateTimeSchema,
});
export type WeeklyReview = z.infer<typeof WeeklyReviewSchema>;

export const QuarterGoalSchema = z.object({
  id: z.string().min(1),
  quarter: z.enum(['Q1', 'Q2', 'Q3', 'Q4']),
  monthKey: MonthKeySchema.nullable().default(null),
  goalId: z.string().nullable().default(null),
  title: z.string().min(1),
  progress: z.number().int().min(0).max(100).default(0),
  status: z.enum(['active', 'done', 'dropped']).default('active'),
});
export type QuarterGoal = z.infer<typeof QuarterGoalSchema>;

export const BacklinkSchema = z.object({
  id: z.string().min(1),
  fromType: EntityTypeSchema,
  fromId: z.string().min(1),
  fromTitle: z.string().min(1),
  toType: EntityTypeSchema,
  toId: z.string().min(1),
  toTitle: z.string().min(1),
  relation: z.string().default('connected'),
  createdAt: IsoDateTimeSchema,
});
export type Backlink = z.infer<typeof BacklinkSchema>;

// ============================================================================
// Root State Snapshot
// ============================================================================

export const SecondBrainStateSchema = z.object({
  version: z.number().int().default(1),
  updatedAt: IsoDateTimeSchema,
  settings: SettingsSchema,
  goals: z.array(GoalSchema),
  fixedPoints: z.array(FixedPointSchema),
  tasks: z.array(TaskSchema),
  dailyPlans: z.record(DateKeySchema, DailyPlanSchema),
  timeLogs: z.array(TimeLogSchema),
  inbox: z.array(InboxItemSchema),
  guides: z.array(GuideSchema),
  papers: z.array(PaperSchema),
  techLinks: z.array(TechLinkSchema),
  workoutTemplates: z.array(WorkoutTemplateSchema),
  fitnessLogs: z.array(FitnessLogSchema),
  contentItems: z.array(ContentItemSchema),
  clients: z.array(ClientSchema),
  careerApplications: z.array(CareerApplicationSchema),
  proofMap: z.array(ProofMapItemSchema),
  budgetMonths: z.record(MonthKeySchema, BudgetMonthSchema),
  budgetEntries: z.array(BudgetEntrySchema),
  budgetSubscriptions: z.array(BudgetSubscriptionSchema),
  budgetGoals: z.array(BudgetGoalSchema),
  chessRatings: z.array(ChessRatingSchema),
  chessTraining: z.array(ChessTrainingLogSchema),
  chessMistakes: z.array(ChessMistakeSchema),
  chessLinks: z.array(ChessDriveLinkSchema),
  agents: z.array(AgentSchema),
  agentRecipes: z.array(AgentRecipeSchema),
  agentMissions: z.array(AgentMissionSchema),
  weeklyReviews: z.array(WeeklyReviewSchema),
  quarterGoals: z.array(QuarterGoalSchema),
  backlinks: z.array(BacklinkSchema),
  // Added in version 2. Defaults keep older saved data and backups readable.
  habits: z.array(HabitSchema).default([]),
  habitLogs: z.array(HabitLogSchema).default([]),
  mealPlan: z.array(MealPlanItemSchema).default([]),
  foodLogs: z.array(FoodLogSchema).default([]),
  waterGlasses: z.record(DateKeySchema, z.number().int().min(0).max(40)).default({}),
  quickLinks: z.array(QuickLinkSchema).default([]),
  courseTracks: z.array(CourseTrackSchema).default([]),
  // Added in version 8, when roadmaps became courses made of tasks.
  courses: z.array(CourseSchema).default([]),
  trainingPlan: TrainingPlanSchema.nullable().default(null),
});
export type SecondBrainState = z.infer<typeof SecondBrainStateSchema>;
