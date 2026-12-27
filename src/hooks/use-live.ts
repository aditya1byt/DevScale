"use client";
import { useEffect, useEffectEvent } from "react";

export function useLive(
  enabled: boolean,
  path: string,
  reload: (kind: string) => void,
) {
  const refresh = useEffectEvent(reload);
  useEffect(() => {
    if (!enabled) return;
    let source: EventSource | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    function connect() {
      source = new EventSource(path);
      source.onmessage = (event) => refresh(event.data);
      source.onerror = () => {
        source?.close();
        retry = setTimeout(connect, 3000);
      };
    }
    connect();
    const backstop = setInterval(() => {
      if (source?.readyState !== EventSource.OPEN && !document.hidden)
        refresh("reload:connected");
    }, 45000);
    return () => {
      source?.close();
      clearTimeout(retry);
      clearInterval(backstop);
    };
  }, [enabled, path]);
}
