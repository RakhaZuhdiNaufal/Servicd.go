'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase-client';

export interface UseRealtimeRefreshOptions {
  channelName: string;
  tables: string[];
  queryKeys: QueryKey[];
  enabled?: boolean;
  debounceMs?: number;
}

/**
 * Berlangganan Supabase Realtime `postgres_changes` untuk daftar tabel public
 * dan meng-invalidate query TanStack Query terkait secara ter-debounce.
 */
export function useRealtimeRefresh({
  channelName,
  tables,
  queryKeys,
  enabled = true,
  debounceMs = 250
}: UseRealtimeRefreshOptions) {
  const qc = useQueryClient();
  const queryKeysRef = useRef<QueryKey[]>(queryKeys);
  queryKeysRef.current = queryKeys;

  const tablesKey = tables.join(',');

  useEffect(() => {
    if (!enabled || !tablesKey) return;

    const tableList = tablesKey.split(',').filter(Boolean);
    if (tableList.length === 0) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleInvalidate = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        for (const queryKey of queryKeysRef.current) {
          void qc.invalidateQueries({ queryKey });
        }
      }, debounceMs);
    };

    const channel = supabase.channel(channelName);
    for (const table of tableList) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        scheduleInvalidate
      );
    }
    channel.subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [channelName, tablesKey, enabled, debounceMs, qc]);
}
