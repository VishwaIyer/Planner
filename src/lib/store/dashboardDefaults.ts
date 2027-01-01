import type { ChessDriveLink, CourseTrack, QuickLink } from '@/lib/schemas';

/** An empty url renders as "Add link" on the card. */
export const DEFAULT_QUICK_LINKS: QuickLink[] = [
  // The Artistic Vagabond
  { id: 'ql-instagram-1', label: 'Instagram', url: '', group: 'content' },
  { id: 'ql-notion-vagabond', label: 'Notion page', url: '', group: 'content' },
  { id: 'ql-claude-vagabond', label: 'Claude project', url: '', group: 'assistant' },
  { id: 'ql-muse-vagabond', label: 'Muse chat', url: '', group: 'assistant' },
  { id: 'ql-linkedin', label: 'LinkedIn', url: '', group: 'content' },
  // Chess with a Hoodie
  { id: 'ql-instagram-2', label: 'Instagram', url: '', group: 'content' },
  {
    id: 'ql-notion-chessnova',
    label: 'Notion page',
    url: 'https://app.notion.com/p/4042955682d3809e8192e492c686e463',
    group: 'content',
  },
  { id: 'ql-claude-chess', label: 'Claude project', url: '', group: 'assistant' },
  { id: 'ql-muse-chess', label: 'Muse chat', url: '', group: 'assistant' },
  // Grow with Vishi
  { id: 'ql-instagram-3', label: 'Instagram', url: '', group: 'content' },
  {
    id: 'ql-notion-brand',
    label: 'Notion page',
    url: 'https://app.notion.com/p/3f62955682d3801db412eaf4bf7d7e0b',
    group: 'content',
  },
  { id: 'ql-claude-vishi', label: 'Claude project', url: '', group: 'assistant' },
  { id: 'ql-muse-vishi', label: 'Muse chat', url: '', group: 'assistant' },
  { id: 'ql-gemini', label: 'Gemini chat', url: 'https://gemini.google.com/app', group: 'assistant' },

  { id: 'ql-claude', label: 'Claude', url: 'https://claude.ai/new', group: 'assistant' },
  {
    id: 'ql-claude-duet',
    label: 'Claude Duet',
    url: 'https://claude.com/product/claude-duet',
    group: 'assistant',
  },
  {
    id: 'ql-notion-papers',
    label: 'Research papers',
    url: 'https://app.notion.com/p/4482955682d381f18e15c80faef29cd2',
    group: 'notion',
  },
  {
    id: 'ql-notion-projects',
    label: 'Tech projects',
    url: 'https://app.notion.com/p/4482955682d3818c8f4aff6aaa0cd671',
    group: 'notion',
  },
  {
    id: 'ql-notion-notes',
    label: 'Course notes',
    url: 'https://app.notion.com/p/4482955682d381139aefee1d88ae4470',
    group: 'notion',
  },
  {
    id: 'ql-notion-brewnova',
    label: 'BrewNova in Notion',
    url: 'https://app.notion.com/p/8022955682d38211bbc4813b0f38699b',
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
