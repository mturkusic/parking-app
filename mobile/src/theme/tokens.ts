// Generisano iz tokens.json. Ne mijenjaj ručno.
export const tokens = {
  "color": {
    "bg": "#ffffff",
    "surface": "#f3f6fb",
    "surface-accent": "#e6eefc",
    "border": "#d6dfed",
    "border-input": "#6e7d94",
    "text": "#0f1c30",
    "text-muted": "#475569",
    "accent": "#0b2a5b",
    "on-accent": "#ffffff",
    "danger": "#b42318",
    "on-danger": "#ffffff",
    "success": "#1b7a3e",
    "warning": "#8a5300",
    "warning-surface": "#fff3d4"
  },
  "zone": {
    "a": "#d0453b",
    "b": "#d99a00",
    "c": "#2f7fd1",
    "d": "#7b5bd1"
  },
  "font": {
    "sans": "Manrope, system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
    "mono": "ui-monospace, SFMono-Regular, Menlo, monospace"
  },
  "type": {
    "xs": {
      "size": 12,
      "line": 16,
      "weight": 600
    },
    "sm": {
      "size": 14,
      "line": 20,
      "weight": 500
    },
    "base": {
      "size": 16,
      "line": 24,
      "weight": 500
    },
    "lg": {
      "size": 20,
      "line": 28,
      "weight": 700
    },
    "xl": {
      "size": 28,
      "line": 34,
      "weight": 800
    },
    "timer": {
      "size": 48,
      "line": 52,
      "weight": 800
    }
  },
  "space": [
    0,
    4,
    8,
    12,
    16,
    20,
    24,
    32,
    48
  ],
  "radius": {
    "sm": 8,
    "md": 14,
    "lg": 22,
    "pill": 999
  },
  "size": {
    "touch": 48,
    "button-sm": 40,
    "button-md": 48,
    "button-lg": 56,
    "input": 52,
    "tabbar": 64,
    "icon": 24
  },
  "motion": {
    "fast": "120ms",
    "base": "220ms",
    "ease": "cubic-bezier(.2,.8,.2,1)"
  }
} as const;