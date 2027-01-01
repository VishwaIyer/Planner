import type { ChessDriveLink, CourseTrack, QuickLink } from '@/lib/schemas';

/** An empty url renders as "Add link" on the card. */
export const DEFAULT_QUICK_LINKS: QuickLink[] = [
  { id: 'ql-instagram-1', label: 'Tech, AI and lifestyle', url: '', group: 'content' },
  { id: 'ql-instagram-2', label: 'Chess', url: '', group: 'content' },
  { id: 'ql-instagram-3', label: 'BrewNova Instagram', url: '', group: 'content' },
  { id: 'ql-youtube', label: 'YouTube', url: '', group: 'content' },
  { id: 'ql-linkedin', label: 'LinkedIn', url: '', group: 'content' },
  {
    id: 'ql-notion-brand',
    label: 'Personal Brand OS',
    url: 'https://app.notion.com/p/3445152ff96f80fbad3ef5718c3f0179',
    group: 'content',
  },
  {
    id: 'ql-notion-chessnova',
    label: 'ChessNova in Notion',
    url: 'https://app.notion.com/p/35d5152ff96f803c867af581a3bc30b0',
    group: 'content',
  },
  {
    id: 'ql-notion-brewnova',
    label: 'BrewNova in Notion',
    url: 'https://app.notion.com/p/3355152ff96f80a086d6f5c2351c56ec',
    group: 'content',
  },
  { id: 'ql-claude', label: 'Claude', url: 'https://claude.ai/new', group: 'assistant' },
  {
    id: 'ql-claude-duet',
    label: 'Claude Duet',
    url: 'https://claude.com/product/claude-duet',
    group: 'assistant',
  },
  { id: 'ql-gemini', label: 'Gemini', url: 'https://gemini.google.com/app', group: 'assistant' },
  { id: 'ql-muse', label: 'Muse', url: '', group: 'assistant' },
  {
    id: 'ql-notion-papers',
    label: 'Research papers',
    url: 'https://app.notion.com/p/4485152ff96f8178bf6ec0ffa9dc10a5',
    group: 'notion',
  },
  {
    id: 'ql-notion-projects',
    label: 'Tech projects',
    url: 'https://app.notion.com/p/4485152ff96f81b2807dd7def7c44d44',
    group: 'notion',
  },
  {
    id: 'ql-notion-notes',
    label: 'Course notes',
    url: 'https://app.notion.com/p/4485152ff96f81f89e38e8210f78a71f',
    group: 'notion',
  },
  { id: 'ql-tuf', label: 'takeUforward', url: 'https://takeuforward.org/', group: 'coding' },
];

function course(id: string, platform: string, url: string): CourseTrack {
  return { id, platform, url, currentCourse: '', courseUrl: '', progress: 0 };
}

export const DEFAULT_COURSE_TRACKS: CourseTrack[] = [
  course('course-udemy', 'Udemy', 'https://www.udemy.com/home/my-courses/learning/'),
  course('course-kodekloud', 'KodeKloud', 'https://learn.kodekloud.com/'),
  course('course-datacamp', 'DataCamp', 'https://app.datacamp.com/learn'),
  course('course-educative', 'Educative', 'https://www.educative.io/learn'),
  course('course-youtube', 'YouTube', 'https://www.youtube.com/feed/playlists'),
  course('course-linkedin', 'LinkedIn Learning', 'https://www.linkedin.com/learning/'),
  course('course-mongodb', 'MongoDB', 'https://learn.mongodb.com/'),
  course('course-huggingface', 'Hugging Face', 'https://huggingface.co/learn'),
];

export const DEFAULT_CHESS_LINKS: ChessDriveLink[] = [
  {
    id: 'chess-drive-library',
    label: 'Chess library',
    url: 'https://drive.google.com/drive/folders/13FmpT4-hU01XpRRUGgrmnKmHzCLiFHyM',
  },
  {
    id: 'chess-drive-curriculum',
    label: 'Chess curriculum',
    url: 'https://drive.google.com/drive/folders/1wIoahc0vUQTbH1GDMhj10eZFAkddcl78',
  },
  { id: 'chess-circlechess', label: 'CircleChess', url: 'https://circlechess.com/' },
];
