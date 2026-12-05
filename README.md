# Dayflow — Interactive To-Do List

A calm, modern, zero-dependency To-Do List web application built with **vanilla HTML, CSS, and JavaScript** featuring glassmorphism styling, smooth micro-animations, inline editing, theme persistence, and safe `localStorage` data management.

## Live Demo

- **Live Demo:** `[Live Demo Link Placeholder](https://your-username.github.io/your-repo-name/)`

## Screenshot

> ![Dayflow To-Do List Screenshot Placeholder](./screenshot-placeholder.png)
> _Replace this placeholder with a screenshot of your deployed app._

## Features

- **Add Tasks Effortlessly:** Submit tasks via the form button or by pressing `Enter` (`submit` event with `preventDefault`).
- **Input Validation:** Trims whitespace and rejects empty tasks with a gentle shake animation and accessible feedback message.
- **Complete & Undo:** Toggle tasks between active and completed states with an animated checkmark, strike-through styling, and faded appearance.
- **Inline Editing:** Double-click any task to edit it in place (`Enter` or blur saves, `Esc` cancels).
- **Delete & Clear Completed:** Remove individual tasks with a smooth slide-out transition, or clear all completed tasks in one click.
- **Filter Tabs:** Switch between **All**, **Active**, and **Done** views with active tab persistence in `localStorage`.
- **Live Counter & Progress Bar:** Displays an `aria-live` remaining-tasks counter (e.g. `3 tasks left`) and a smooth completion progress bar.
- **Light & Dark Mode:** Toggle between themes at any time, automatically saved to `localStorage` (and respecting system preferences on first visit).
- **XSS-Safe Rendering:** Renders all user text exclusively via `document.createElement` and `textContent` — never `innerHTML`.
- **Accessible & Responsive:** Semantic HTML, visible `:focus-visible` outlines, keyboard navigation, reduced-motion support, and responsive Flexbox layout across mobile, tablet, and desktop.

## How Data Is Saved and Loaded

All tasks live in a single state array (`let tasks = []`) of objects shaped like `{ id: 1700000000000, text: "Buy milk", done: false }`.

- **Saving (`save()`):** Every state change (adding, toggling, editing, deleting, or clearing tasks) serializes the array with `JSON.stringify(tasks)` and writes it to browser storage via `localStorage.setItem("dayflow_tasks_v1", ...)`. Selected filter (`dayflow_filter_v1`) and theme (`dayflow_theme_v1`) preferences are persisted the same way.
- **Loading (`load()`):** On page start-up, `load()` reads `localStorage.getItem("dayflow_tasks_v1")` and parses it inside a `try/catch` block using `JSON.parse`. If the stored data is missing, malformed, corrupted, or not an array of valid task objects, `load()` safely catches the error and falls back to an empty array (`tasks = []`). Finally, `render()` rebuilds the entire DOM list from `tasks`.

```text
Save flow:   tasks array  ──▶ JSON.stringify() ──▶ localStorage.setItem()
Load flow:   localStorage.getItem() ──▶ JSON.parse() [try/catch] ──▶ tasks array ──▶ render()
```

## How to Run Locally

No build step, bundler, or package installation is required.

1. **Open Directly:** Double-click `index.html` to open it in any modern browser.
2. **VS Code Live Server:** Open the project folder in VS Code, right-click `index.html`, and choose **Open with Live Server**.
3. **Deploy on GitHub Pages:** Push `index.html`, `style.css`, `app.js`, and `README.md` to a GitHub repository, then enable **Settings → Pages → Deploy from branch (`main` / root)**.
