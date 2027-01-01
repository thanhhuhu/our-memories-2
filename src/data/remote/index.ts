import { usingApi } from '@/lib/backend';
import { supabase } from '@/lib/supabase';

import { apiRemote } from './api';
import { createSupabaseRemote } from './supabase';
import type { Remote } from './types';

export type { BackendInfo, Remote } from './types';

/** The server in use, or `null` in the local demo mode. */
export const remote: Remote | null = usingApi ? apiRemote : supabase ? createSupabaseRemote(supabase) : null;
