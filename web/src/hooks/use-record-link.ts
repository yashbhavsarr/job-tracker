import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

export function useRecordLink<T extends { id: string }>(
  param: string, records: T[], open: (item: T) => void, ready: boolean,
) {
  const id = useSearchParams().get(param);
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!id) handled.current = null;
    if (!ready || !id || id === handled.current) return;
    const item = records.find(record => record.id === id);
    if (item) {
      handled.current = id;
      open(item);
    }
  }, [id, records, open, ready]);
}
