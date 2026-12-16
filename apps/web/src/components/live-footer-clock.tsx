"use client";

import { useEffect, useState } from "react";

export function LiveFooterClock() {
  const [timeText, setTimeText] = useState("--:--");

  useEffect(() => {
    function refresh() {
      try {
        setTimeText(
          new Date().toLocaleTimeString("en-IN", {
            timeZone: "Asia/Kolkata",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          }),
        );
      } catch {
        setTimeText("IST");
      }
    }
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => clearInterval(timer);
  }, []);

  return <span className="ws-footer-clock">● INDIA · {timeText} IST · WORLDWIDE</span>;
}
