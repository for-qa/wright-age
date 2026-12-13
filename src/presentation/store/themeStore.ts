import { create } from 'zustand';
import { themeRepository } from '../../data/di/container';
import { notifyLearningWrite } from '../../data/cloud/cloudEvents';

interface ThemeState {
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  hydrateFromStorage: () => void;
}

export const useThemeStore = create<ThemeState>((set) => {
  const initialTheme = themeRepository.getTheme();
  document.documentElement.dataset.theme = initialTheme;

  return {
    theme: initialTheme,
    toggleTheme: () =>
      set((state) => {
        const newTheme = state.theme === 'dark' ? 'light' : 'dark';
        themeRepository.setTheme(newTheme);
        document.documentElement.dataset.theme = newTheme;
        notifyLearningWrite('theme');
        return { theme: newTheme };
      }),
    hydrateFromStorage: () => {
      const nextTheme = themeRepository.getTheme();
      document.documentElement.dataset.theme = nextTheme;
      set({ theme: nextTheme });
    },
  };
});
