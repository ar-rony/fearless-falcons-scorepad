import { Colors } from '@/constants/theme';
import { useEffectiveScheme } from '@/hooks/use-theme-mode';

export function useTheme() {
  const scheme = useEffectiveScheme();
  return Colors[scheme];
}
