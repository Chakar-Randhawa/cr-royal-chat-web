import { Moon, Sun, Zap, type LucideIcon } from "lucide-react";
import type { ThemeName } from "@/lib/themes";

export const THEME_ICONS: Record<ThemeName, LucideIcon> = {
  amoled_dark: Moon,
  cyberpunk: Zap,
  clean_white: Sun,
};
