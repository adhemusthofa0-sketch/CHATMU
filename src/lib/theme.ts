export type ThemeMode = "light" | "dark" | "system";

export function getTheme(): ThemeMode {
  if (typeof localStorage === "undefined") return "system";
  return (localStorage.getItem("chatmu-theme") as ThemeMode) || "system";
}

export function applyTheme(mode: ThemeMode) {
  localStorage.setItem("chatmu-theme", mode);
  const dark = mode === "dark" || (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}
