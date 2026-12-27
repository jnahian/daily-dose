import { Laptop, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { Button } from '@/components/ui/button';
import { SidebarTrigger } from '@/components/ui/sidebar';

const themes = [
  { value: 'light', label: 'Light mode', icon: Sun },
  { value: 'system', label: 'System theme', icon: Laptop },
  { value: 'dark', label: 'Dark mode', icon: Moon },
] as const;

export function AdminTopBar() {
  const { theme, setTheme } = useTheme();

  return (
    <header className="h-12 shrink-0 border-b border-divider px-3 flex items-center justify-between gap-2">
      <SidebarTrigger />
      <div className="flex items-center gap-0.5" role="group" aria-label="Theme">
        {themes.map(({ value, label, icon: Icon }) => (
          <Button
            key={value}
            variant={theme === value ? 'secondary' : 'ghost'}
            size="icon-sm"
            aria-label={label}
            aria-pressed={theme === value}
            title={label}
            onClick={() => setTheme(value)}
          >
            <Icon />
          </Button>
        ))}
      </div>
    </header>
  );
}
