import { useStore } from '../store/useStore';
import { accountName, useCloud } from './cloud';

/** The name to sign new work with. Empty when we don't know it: never fill it with someone else's. */
export function useAuthor(): string {
  const profile = useStore((s) => s.settings.profile.name);
  const account = useCloud((s) => accountName(s.account));
  return profile.trim() || account;
}
