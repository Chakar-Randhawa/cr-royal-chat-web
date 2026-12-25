"use client";

import { Check } from "lucide-react";
import { THEME_ICONS } from "@/components/theme/theme-icons";
import { useTheme } from "@/hooks/use-theme";
import { THEME_META, THEMES } from "@/lib/themes";
import { cn } from "@/lib/utils";

/** All themes laid out as selectable cards — the full-page counterpart of a dropdown. */
export function ThemePicker() {
  const { theme, setTheme } = useTheme();

  return (
    <div role="radiogroup" aria-label="Theme" className="space-y-2">
      {THEMES.map((name) => {
        const Icon = THEME_ICONS[name];
        const isActive = name === theme;

        return (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => setTheme(name)}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl border p-4 text-left transition-colors",
              isActive ? "border-primary bg-secondary" : "border-border hover:bg-secondary"
            )}
          >
            <Icon className="h-5 w-5 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{THEME_META[name].label}</span>
              <span className="block text-xs text-muted-foreground">{THEME_META[name].description}</span>
            </span>
            {isActive && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}
