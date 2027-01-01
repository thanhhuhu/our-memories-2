import { couple } from '@/config';
import type { Tone } from '@/constants/theme';

import type { Person, Session } from '../types';

const PERSON_TONES: Tone[] = ['sky', 'rose'];
export type Member = { id: string; name?: string | null; avatar?: string | null };

export function toPeople(members: Member[], me?: Session['user']): Record<string, Person> {
  const out: Record<string, Person> = {};
  members.forEach((m, i) => {
    const fallback = m.id === me?.id ? (me.email?.split('@')[0] ?? 'Me') : (couple.initials[i] ?? '?');
    const name = m.name?.trim() || fallback;
    out[m.id] = {
      id: m.id,
      name,
      initial: name.charAt(0).toUpperCase(),
      tone: PERSON_TONES[i % 2],
      avatar: m.avatar ?? undefined,
    };
  });
  return out;
}
