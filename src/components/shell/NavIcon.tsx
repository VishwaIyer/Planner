import {
  Activity,
  BookOpen,
  Bot,
  Briefcase,
  CheckSquare,
  Clapperboard,
  Compass,
  Crown,
  Dumbbell,
  FileText,
  Film,
  Inbox,
  Link2,
  Map as MapIcon,
  Repeat,
  Settings,
  Sun,
  Target,
  Utensils,
  Wallet,
} from 'lucide-react';
import type { NavItem } from '@/lib/navigation';

export function NavIcon({
  name,
  className = 'h-4 w-4',
}: {
  name: NavItem['icon'];
  className?: string;
}) {
  const props = { className, strokeWidth: 1.5, 'aria-hidden': true as const };

  switch (name) {
    case 'sun':
      return <Sun {...props} />;
    case 'check-square':
      return <CheckSquare {...props} />;
    case 'film':
      return <Film {...props} />;
    case 'compass':
      return <Compass {...props} />;
    case 'map':
      return <MapIcon {...props} />;
    case 'book-open':
      return <BookOpen {...props} />;
    case 'file-text':
      return <FileText {...props} />;
    case 'link':
      return <Link2 {...props} />;
    case 'dumbbell':
      return <Dumbbell {...props} />;
    case 'activity':
      return <Activity {...props} />;
    case 'repeat':
      return <Repeat {...props} />;
    case 'utensils':
      return <Utensils {...props} />;
    case 'clapperboard':
      return <Clapperboard {...props} />;
    case 'briefcase':
      return <Briefcase {...props} />;
    case 'target':
      return <Target {...props} />;
    case 'wallet':
      return <Wallet {...props} />;
    case 'crown':
      return <Crown {...props} />;
    case 'bot':
      return <Bot {...props} />;
    case 'inbox':
      return <Inbox {...props} />;
    case 'settings':
      return <Settings {...props} />;
  }
}
