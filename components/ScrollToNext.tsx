"use client";
import { useEffect } from "react";

export default function ScrollToNext() {
  useEffect(() => {
    document.getElementById("next")?.scrollIntoView({ block: "center" });
  }, []);
  return null;
}
