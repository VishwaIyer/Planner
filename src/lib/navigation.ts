export interface NavItem {
  href: string;
  label: string;
  icon:
    | 'sun'
    | 'check-square'
    | 'film'
    | 'compass'
    | 'map'
    | 'book-open'
    | 'file-text'
    | 'link'
    | 'dumbbell'
    | 'activity'
    | 'repeat'
    | 'utensils'
    | 'clapperboard'
    | 'briefcase'
    | 'target'
    | 'wallet'
    | 'crown'
    | 'bot'
    | 'settings'
    | 'inbox';
  phase?: number;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Plan',
    items: [
      { href: '/', label: 'Today', icon: 'sun', phase: 1 },
      { href: '/tasks', label: 'Tasks', icon: 'check-square', phase: 2 },
      { href: '/reel', label: 'The Reel', icon: 'film', phase: 7 },
      { href: '/review', label: 'Weekly review', icon: 'compass', phase: 7 },
    ],
  },
  {
    label: 'Learn',
    items: [
      { href: '/guides', label: 'Guides', icon: 'book-open', phase: 3 },
      { href: '/papers', label: 'Research papers', icon: 'file-text', phase: 6 },
      { href: '/links', label: 'Tech links', icon: 'link', phase: 6 },
    ],
  },
  {
    label: 'Body',
    items: [
      { href: '/workouts', label: 'Gym', icon: 'dumbbell', phase: 6 },
      { href: '/food', label: 'Food', icon: 'utensils' },
      { href: '/habits', label: 'Habits', icon: 'repeat' },
      { href: '/fitness', label: 'Training log', icon: 'activity', phase: 6 },
    ],
  },
  {
    label: 'Create',
    items: [
      { href: '/content', label: 'Content studio', icon: 'clapperboard', phase: 5 },
      { href: '/clients', label: 'Clients', icon: 'briefcase', phase: 5 },
      { href: '/career', label: 'Career', icon: 'target', phase: 5 },
    ],
  },
  {
    label: 'Money',
    items: [{ href: '/budget', label: 'Budget', icon: 'wallet', phase: 5 }],
  },
  {
    label: 'Play',
    items: [{ href: '/chess', label: 'Chess', icon: 'crown', phase: 6 }],
  },
  {
    label: 'Command',
    items: [
      { href: '/agents', label: 'Agents', icon: 'bot', phase: 4 },
      { href: '/inbox', label: 'Capture inbox', icon: 'inbox', phase: 4 },
      { href: '/settings', label: 'Settings', icon: 'settings', phase: 2 },
    ],
  },
];

export const MOBILE_PRIMARY_NAV: NavItem[] = [
  { href: '/', label: 'Today', icon: 'sun' },
  { href: '/tasks', label: 'Tasks', icon: 'check-square' },
  { href: '/inbox', label: 'Capture', icon: 'inbox' },
  { href: '/agents', label: 'Agents', icon: 'bot' },
];
