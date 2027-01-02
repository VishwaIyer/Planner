import type {
  Agent,
  AgentRecipe,
  FixedPoint,
  Goal,
  SecondBrainState,
} from '@/lib/schemas';
import { DEFAULT_CHESS_LINKS, DEFAULT_COURSE_TRACKS, DEFAULT_QUICK_LINKS } from './dashboardDefaults';
import { CURRENT_STATE_VERSION } from './migrate';

export const DEFAULT_GOALS: Goal[] = [
  {
    id: 'goal-ai-job',
    title: 'Land a six-figure (EUR 100k+) AI job in Ireland',
    shortTag: 'career',
    evidence: 'Applications, conversations, interviews, portfolio proof',
    priority: 1,
    weeklyTargetHours: 10,
    archived: false,
  },
  {
    id: 'goal-ai-consulting',
    title: 'AI consulting for Irish businesses',
    shortTag: 'consulting',
    evidence: 'Leads, calls, paying clients',
    priority: 2,
    weeklyTargetHours: 8,
    archived: false,
  },
  {
    id: 'goal-content',
    title: 'Content creation in tech and lifestyle, plus personal brand',
    shortTag: 'content',
    evidence: 'Published pieces, consistency',
    priority: 3,
    weeklyTargetHours: 6,
    archived: false,
  },
  {
    id: 'goal-video',
    title: 'Video editing as a skill and a service',
    shortTag: 'video',
    evidence: 'Edits finished, client work',
    priority: 4,
    weeklyTargetHours: 5,
    archived: false,
  },
  {
    id: 'goal-chess',
    title: 'Chess improvement',
    shortTag: 'chess',
    evidence: 'Rating, training hours, mistakes fixed',
    priority: 5,
    weeklyTargetHours: 4,
    archived: false,
  },
  {
    id: 'goal-fitness',
    title: 'Hybrid athlete fitness',
    shortTag: 'fitness',
    evidence: 'Sessions completed, key benchmarks',
    priority: 6,
    weeklyTargetHours: 5,
    archived: false,
  },
];

export const DEFAULT_FIXED_POINTS: FixedPoint[] = [
  {
    id: 'fp-ucc-chess-hackathon',
    title: 'UCC Chess AI Hackathon',
    dateKey: null,
    displayDate: 'February 2027 (TBD)',
    category: 'hackathon',
    notes: 'University College Cork chess AI hackathon — exact date to be confirmed.',
  },
  {
    id: 'fp-java-contest',
    title: 'Java Programming Contest',
    dateKey: '2027-03-14',
    displayDate: '14 March 2027',
    category: 'contest',
    notes: 'Competitive programming contest in Java.',
  },
  {
    id: 'fp-msc-end',
    title: 'MSc in AI & Data Science Ends',
    dateKey: '2027-09-01',
    displayDate: 'September 2027',
    category: 'academic',
    notes: 'Completion of MSc in AI & Data Science at UCC, Cork.',
  },
];

export const DEFAULT_AGENTS: Agent[] = [
  {
    id: 'agent-claude',
    name: 'Claude',
    strengths: 'Scripting, copywriting, coding, system architecture, planning',
    url: 'https://claude.ai/new',
    color: '#FF7A1A',
    notes: 'Primary partner for coding, long-form scripts, paper distillation, and planning.',
  },
  {
    id: 'agent-gemini',
    name: 'Gemini Pro',
    strengths: 'Market & competitor research, Irish SME outreach research, Google tools',
    url: 'https://gemini.google.com/app',
    color: '#F3ECE4',
    notes: 'Best for live research, comparing tools, Irish market leads, and synthesizing sources.',
  },
  {
    id: 'agent-muse',
    name: 'Muse',
    strengths: 'Studying competitors’ Reels, pacing, hooks, and short-form video breakdowns',
    url: '',
    color: '#A3978B',
    notes: 'Add your Muse workspace URL in Settings or here when ready.',
  },
];

const JSON_REPLY_FOOTER = `

End your reply with a fenced JSON block matching this exact schema so my Second Brain can import it:
\`\`\`json
{
  "summary": "One-sentence summary of the output",
  "tasks": [
    { "title": "Concrete next task", "estimateMinutes": 45, "energy": "deep", "notes": "" }
  ],
  "contentIdeas": [
    { "title": "Optional content angle", "pillar": "tech", "hook": "Opening line", "format": "short_reel" }
  ],
  "notes": [
    { "title": "Key takeaway", "body": "Concise detail" }
  ]
}
\`\`\``;

export const DEFAULT_AGENT_RECIPES: AgentRecipe[] = [
  {
    id: 'recipe-tuf-dsa-breakdown',
    title: 'TakeUForward / DSA Pattern Drill',
    category: 'dsa',
    description: 'Break a DSA problem or TUF topic into intuition, Java template, edge cases, and follow-up drills.',
    recommendedAgentId: 'agent-claude',
    variables: ['today', 'course_task', 'task'],
    allowBudgetContext: false,
    promptTemplate:
      'Date: {{today}}. I am preparing in Java for a 14 March 2027 programming contest and AI/backend interviews.\n' +
      'Topic / step: {{course_task}}\nTask: {{task}}\n\n' +
      'Give me: (1) core pattern intuition, (2) clean Java implementation sketch with time/space complexity, (3) 3 tricky edge cases, and (4) 3 follow-up practice tasks.' +
      JSON_REPLY_FOOTER,
  },
  {
    id: 'recipe-roadmap-sprint',
    title: 'Course Task to Concrete Sprint',
    category: 'learning',
    description: 'Turn a dense course task into 25–60m executable tasks with a tiny portfolio artifact.',
    recommendedAgentId: 'agent-claude',
    variables: ['today', 'course_task', 'goal'],
    allowBudgetContext: false,
    promptTemplate:
      'Date: {{today}}. Goal: {{goal}}.\nCourse task: {{course_task}}\n\n' +
      'Break this into concrete 30–60 minute deep-work tasks I can actually finish this week, plus one small proof-of-work artifact I can link in my portfolio.' +
      JSON_REPLY_FOOTER,
  },
  {
    id: 'recipe-paper-five-line',
    title: 'Research Paper 5-Line Distillation & Implementation Plan',
    category: 'papers',
    description: 'Distill a paper into Problem, Idea, Evidence, Weakness, How I Could Use It, plus an implementation checklist.',
    recommendedAgentId: 'agent-claude',
    variables: ['today', 'paper_note'],
    allowBudgetContext: false,
    promptTemplate:
      'Date: {{today}}. Help me deeply understand this research paper:\n{{paper_note}}\n\n' +
      '1) Refine the 5-line note (Problem, Idea, Evidence, Weakness, How I can use it in my MSc or AI consulting).\n' +
      '2) Propose a minimal reproduction / experiment in tasks.\n' +
      '3) Suggest 1 technical content angle.' +
      JSON_REPLY_FOOTER,
  },
  {
    id: 'recipe-paper-draft-critique',
    title: 'Research Paper Draft Reviewer',
    category: 'papers',
    description: 'Tighten clarity, claims, methodology gaps, and reviewer objections on my own paper draft.',
    recommendedAgentId: 'agent-claude',
    variables: ['today', 'paper_note'],
    allowBudgetContext: false,
    promptTemplate:
      'Date: {{today}}. Act as a sharp NeurIPS/ICML reviewer for my draft:\n{{paper_note}}\n\n' +
      'List the top 3 methodological or clarity weaknesses, exact revisions to make next, and concrete tasks to close each gap.' +
      JSON_REPLY_FOOTER,
  },
  {
    id: 'recipe-reel-competitor-audit',
    title: 'Competitor Reel & Hook Teardown',
    category: 'content',
    description: 'Analyze a competitor Reel/video for hook mechanics, pacing cuts, retention beats, and my own spin.',
    recommendedAgentId: 'agent-muse',
    variables: ['today', 'content_item', 'task'],
    allowBudgetContext: false,
    promptTemplate:
      'Date: {{today}}. Analyze this reference video / content idea:\n{{content_item}}\nContext: {{task}}\n\n' +
      'Break down: first 3-second hook, visual pacing rhythm, retention loop, and write 3 original hooks tailored to an AI engineer & MSc student in Cork.' +
      JSON_REPLY_FOOTER,
  },
  {
    id: 'recipe-script-from-build',
    title: 'Turn Technical Build into Script + Shot List',
    category: 'content',
    description: 'Convert a finished project, course task, or paper into a tight 60-second script and B-roll shot list.',
    recommendedAgentId: 'agent-claude',
    variables: ['today', 'content_item', 'course_task'],
    allowBudgetContext: false,
    promptTemplate:
      'Date: {{today}}. Turn this build into a crisp, non-cringe tech/lifestyle video script:\nItem: {{content_item}}\nSource context: {{course_task}}\n\n' +
      'Output: 3 hook options, a 130-word spoken script, a concise shot list, and edit tasks.' +
      JSON_REPLY_FOOTER,
  },
  {
    id: 'recipe-video-edit-brief',
    title: 'Client Video Edit Checklist & Cut Plan',
    category: 'content',
    description: 'Structure an editing session (assembly, A-roll tighten, sound, motion, export) for client or brand work.',
    recommendedAgentId: 'agent-claude',
    variables: ['today', 'client', 'task'],
    allowBudgetContext: false,
    promptTemplate:
      'Date: {{today}}. Client / Project: {{client}}\nEdit brief: {{task}}\n\n' +
      'Create a focused edit execution plan broken into timed blocks so I ship cleanly without over-tweaking.' +
      JSON_REPLY_FOOTER,
  },
  {
    id: 'recipe-irish-sme-research',
    title: 'Irish SME AI Consulting Market Research',
    category: 'clients',
    description: 'Research an Irish business vertical, workflow bottlenecks, and a clear ROI-first AI automation pitch.',
    recommendedAgentId: 'agent-gemini',
    variables: ['today', 'client'],
    allowBudgetContext: false,
    promptTemplate:
      'Date: {{today}}. Target Irish business / lead:\n{{client}}\n\n' +
      'Research their likely manual bottlenecks, 2 realistic high-ROI AI automations I can build quickly, discovery call questions, and concrete outreach tasks.' +
      JSON_REPLY_FOOTER,
  },
  {
    id: 'recipe-startup-proposal',
    title: 'Consulting & Startup Proposal Draft',
    category: 'startup',
    description: 'Draft a crisp 1-page scope, timeline, deliverables, and pricing structure for an AI consulting or startup client.',
    recommendedAgentId: 'agent-claude',
    variables: ['today', 'client'],
    allowBudgetContext: true,
    promptTemplate:
      'Date: {{today}}. Client context:\n{{client}}\n\n' +
      'Draft a tight 1-page proposal: problem, proposed system, 2-week pilot deliverables, success metric, and next-step tasks.' +
      JSON_REPLY_FOOTER,
  },
  {
    id: 'recipe-career-role-gap',
    title: 'EUR 100k+ AI Role Fit & Proof-Map Audit',
    category: 'career',
    description: 'Compare a target Irish AI/ML role description against my background (Java/Spring/DevOps + UCC MSc AI) and flag gaps.',
    recommendedAgentId: 'agent-claude',
    variables: ['today', 'career_role'],
    allowBudgetContext: false,
    promptTemplate:
      'Date: {{today}}. Target role:\n{{career_role}}\n\n' +
      'Map required skills against my profile (former Java/Spring Boot/DevOps backend engineer + MSc AI & Data Science at UCC). Identify exact proof-map gaps, tailored outreach message, and high-leverage prep tasks.' +
      JSON_REPLY_FOOTER,
  },
  {
    id: 'recipe-company-intel',
    title: 'Target Company Interview & Stack Intel',
    category: 'career',
    description: 'Research an Irish AI employer’s engineering blog, tech stack, recent launches, and likely system design prompts.',
    recommendedAgentId: 'agent-gemini',
    variables: ['today', 'career_role'],
    allowBudgetContext: false,
    promptTemplate:
      'Date: {{today}}. Research this target company & role in Ireland:\n{{career_role}}\n\n' +
      'Summarize their AI/engineering stack, recent product news, smart questions for the hiring manager, and prep tasks.' +
      JSON_REPLY_FOOTER,
  },
  {
    id: 'recipe-chess-mistake-clinic',
    title: 'Chess Mistake & Motif Clinic',
    category: 'chess',
    description: 'Turn a missed tactical or positional FEN mistake into a clear mental checklist and training drill.',
    recommendedAgentId: 'agent-claude',
    variables: ['today', 'chess_mistake'],
    allowBudgetContext: false,
    promptTemplate:
      'Date: {{today}}. Chess position / mistake to diagnose:\n{{chess_mistake}}\n\n' +
      'Explain the strategic/tactical motif I missed in plain language, the thinking habit that prevents it next time, and 2 focused study tasks.' +
      JSON_REPLY_FOOTER,
  },
  {
    id: 'recipe-weekly-reset',
    title: 'Weekly Priority & Neglect Reset',
    category: 'planning',
    description: 'Convert weekly review observations into 3 non-negotiable priorities for next week.',
    recommendedAgentId: 'agent-claude',
    variables: ['today', 'task', 'goal'],
    allowBudgetContext: false,
    promptTemplate:
      'Date: {{today}}. Neglected goal: {{goal}}\nWeekly review notes: {{task}}\n\n' +
      'Propose a calm, realistic 3-priority plan for next week respecting 6h weekday / 8h weekend capacity.' +
      JSON_REPLY_FOOTER,
  },
];

export function createInitialSecondBrainState(nowIso: string = new Date().toISOString()): SecondBrainState {
  return {
    version: CURRENT_STATE_VERSION,
    updatedAt: nowIso,
    settings: {
      ownerName: 'Vishwa',
      timezone: 'Europe/Dublin',
      weekdayCapacitiesMinutes: [360, 360, 360, 360, 360, 480, 480],
      plannerWeights: {
        goalPriority: 3,
        dueUrgency: 3,
        goalNeglect: 2.5,
        courseOrder: 1.5,
        rolloverBoost: 2,
      },
      todayLayout: 'dashboard',
      dashboardHeading: 'Veni Vidi Vici',
      dashboardBackground: 'sunrise',
      customBackgroundUrl: '',
      hideBudgetAmounts: false,
      defaultEurInrRate: 90,
      lichessUsername: '',
      chessComUsername: '',
      midnightCutEnabled: true,
      firebaseSyncEnabled: false,
    },
    goals: DEFAULT_GOALS,
    fixedPoints: DEFAULT_FIXED_POINTS,
    tasks: [],
    dailyPlans: {},
    timeLogs: [],
    inbox: [],
    courses: [],
    guides: [],
    papers: [],
    techLinks: [],
    // Honest empty starts per PRD:
    workoutTemplates: [],
    fitnessLogs: [],
    contentItems: [],
    clients: [],
    careerApplications: [],
    proofMap: [],
    budgetMonths: {},
    budgetEntries: [],
    budgetSubscriptions: [],
    budgetGoals: [],
    chessRatings: [],
    chessTraining: [],
    chessMistakes: [],
    chessLinks: DEFAULT_CHESS_LINKS,
    agents: DEFAULT_AGENTS,
    agentRecipes: DEFAULT_AGENT_RECIPES,
    agentMissions: [],
    weeklyReviews: [],
    quarterGoals: [],
    backlinks: [],
    habits: [],
    habitLogs: [],
    mealPlan: [],
    foodLogs: [],
    waterGlasses: {},
    trainingPlan: null,
    quickLinks: DEFAULT_QUICK_LINKS,
    courseTracks: DEFAULT_COURSE_TRACKS,
  };
}
