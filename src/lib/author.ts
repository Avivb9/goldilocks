import type { Study } from '../logic/types';
import { useStore } from '../store/useStore';
import { useCloud } from './cloud';

/** The name to sign new work with. Empty when we don't know it: never fill it with someone else's. */
export function useAuthor(): string {
  const profile = useStore((s) => s.settings.profile.name);
  const account = useCloud((s) => s.account?.name);
  return profile.trim() || account?.trim() || '';
}

export function ownerLabel(s: Pick<Study, 'sample' | 'owner'>): string {
  return s.sample ? 'Sample' : s.owner || 'You';
}
