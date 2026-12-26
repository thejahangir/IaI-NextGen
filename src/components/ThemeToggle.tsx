import { Moon, Sun } from "lucide-react";
import { useTheme } from "../lib/theme";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className }: { className?: string }) {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={label}
      aria-label={label}
      aria-pressed={isDark}
      className={cn(
        "p-2 rounded-xl hover:bg-secondary text-muted-foreground relative transition-colors flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
        className
      )}
    >
      {isDark ? (
        <Sun className="w-5 h-5 text-amber-400" aria-hidden="true" />
      ) : (
        <Moon className="w-5 h-5" aria-hidden="true" />
      )}
    </button>
  );
}
