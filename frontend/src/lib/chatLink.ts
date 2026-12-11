import { createContext, useContext, useEffect } from "react";

/** Lets a page point the floating Ask Gemini button at a chat that already knows its plan. */
export const ChatLinkContext = createContext<(to: string | null) => void>(() => {});

export function useChatLink(to: string) {
  const setLink = useContext(ChatLinkContext);
  useEffect(() => {
    setLink(to);
    return () => setLink(null);
  }, [setLink, to]);
}
