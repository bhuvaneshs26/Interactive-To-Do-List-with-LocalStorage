/* ==========================================================================
   Dayflow — Interactive To-Do List Application Logic
   Architecture:
   - Single source of truth: `let tasks = []`
   - Full DOM rebuild via `render()` using createElement + textContent (no innerHTML)
   - Event delegation on <ul> via `data-action` attributes
   - Safe localStorage persistence with try/catch fallback
   ========================================================================== */

"use strict";

// Storage keys
const STORAGE_KEY_TASKS = "dayflow_tasks_v1";
const STORAGE_KEY_FILTER = "dayflow_filter_v1";
const STORAGE_KEY_THEME = "dayflow_theme_v1";

const VALID_FILTERS = new Set(["all", "active", "done"]);
const SVG_NS = "http://www.w3.org/2000/svg";

// Core application state
let tasks = [];
let currentFilter = "all";
let editingId = null;
let newlyAddedId = null;

// DOM references
const todoForm = document.getElementById("todo-form");
const todoInput = document.getElementById("todo-input");
const inputGroup = document.getElementById("input-group");
const formFeedback = document.getElementById("form-feedback");
const taskList = document.getElementById("task-list");
const tasksCounter = document.getElementById("tasks-counter");
const emptyState = document.getElementById("empty-state");
const emptyTitle = document.getElementById("empty-title");
const emptySubtitle = document.getElementById("empty-subtitle");
const filterTabsContainer = document.querySelector(".filter-tabs");
const clearCompletedBtn = document.getElementById("clear-completed-btn");
const themeToggleBtn = document.getElementById("theme-toggle");
const greetingText = document.getElementById("greeting-text");
const todayDateEl = document.getElementById("today-date");
const progressTrack = document.getElementById("progress-track");
const progressFill = document.getElementById("progress-fill");
const progressLabel = document.getElementById("progress-label");
const progressFraction = document.getElementById("progress-fraction");

/* ==========================================================================
   Persistence: save() & load()
   ========================================================================== */

/**
 * Persist the `tasks` state array to localStorage as JSON.
 */
function save() {
  try {
    localStorage.setItem(STORAGE_KEY_TASKS, JSON.stringify(tasks));
  } catch (error) {
    // Gracefully ignore storage quota or private-mode restrictions
    console.warn("Unable to save tasks to localStorage:", error);
  }
}

/**
 * Load tasks from localStorage safely inside try/catch.
 * Corrupted or invalid JSON falls back to an empty array.
 */
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TASKS);
    if (!raw) {
      tasks = [];
      return;
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      tasks = [];
      return;
    }

    // Sanitize loaded items so malformed objects cannot break rendering
    const baseTime = Date.now();
    tasks = parsed
      .filter((item) => item && typeof item === "object" && typeof item.text === "string")
      .map((item, index) => ({
        id: typeof item.id === "number" && Number.isFinite(item.id) ? item.id : baseTime + index,
        text: item.text.trim(),
        done: Boolean(item.done),
      }))
      .filter((item) => item.text.length > 0);
  } catch (error) {
    console.warn("Corrupted tasks data in localStorage. Resetting to empty list.", error);
    tasks = [];
  }
}

/**
 * Save selected filter tab to localStorage.
 */
function saveFilter(filter) {
  try {
    localStorage.setItem(STORAGE_KEY_FILTER, filter);
  } catch (error) {
    console.warn("Unable to save filter preference:", error);
  }
}

/**
 * Load saved filter tab preference.
 */
function loadFilter() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_FILTER);
    currentFilter = saved && VALID_FILTERS.has(saved) ? saved : "all";
  } catch {
    currentFilter = "all";
  }
}

/**
 * Apply and optionally persist light/dark theme.
 */
function applyTheme(theme, persist = false) {
  const resolved = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", resolved);

  const isDark = resolved === "dark";
  themeToggleBtn.setAttribute("aria-pressed", String(isDark));
  themeToggleBtn.setAttribute(
    "aria-label",
    isDark ? "Switch to light mode" : "Switch to dark mode"
  );

  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY_THEME, resolved);
    } catch (error) {
      console.warn("Unable to save theme preference:", error);
    }
  }
}

/**
 * Load saved theme preference or respect system preference on first visit.
 */
function loadTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_THEME);
    if (saved === "light" || saved === "dark") {
      applyTheme(saved, false);
      return;
    }
  } catch {
    // Ignore storage read errors and fall back to system preference
  }

  const prefersDark =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(prefersDark ? "dark" : "light", false);
}

/* ==========================================================================
   SVG Icon Helpers (using createElementNS — zero innerHTML)
   ========================================================================== */

function createCheckIcon() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "3");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const polyline = document.createElementNS(SVG_NS, "polyline");
  polyline.setAttribute("points", "20 6 9 17 4 12");
  svg.appendChild(polyline);

  return svg;
}

function createTrashIcon() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const path1 = document.createElementNS(SVG_NS, "path");
  path1.setAttribute("d", "M3 6h18");

  const path2 = document.createElementNS(SVG_NS, "path");
  path2.setAttribute("d", "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6");

  const path3 = document.createElementNS(SVG_NS, "path");
  path3.setAttribute("d", "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2");

  svg.appendChild(path1);
  svg.appendChild(path2);
  svg.appendChild(path3);

  return svg;
}

/* ==========================================================================
   DOM Rendering (rebuilds list strictly from `tasks`)
   ========================================================================== */

/**
 * Create a single <li> task element safely using createElement and textContent.
 */
function createTaskElement(task) {
  const li = document.createElement("li");
  li.className = "task-item";
  li.dataset.id = String(task.id);

  if (task.done) {
    li.classList.add("is-done");
  }
  if (task.id === newlyAddedId) {
    li.classList.add("is-entering");
  }

  // Complete / Undo toggle button
  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.className = "task-toggle";
  toggleBtn.dataset.action = "toggle";
  toggleBtn.setAttribute("aria-pressed", String(task.done));
  toggleBtn.setAttribute(
    "aria-label",
    task.done ? `Mark "${task.text}" as active` : `Mark "${task.text}" as completed`
  );
  toggleBtn.appendChild(createCheckIcon());
  li.appendChild(toggleBtn);

  // Either inline edit input or task text span
  if (editingId === task.id) {
    const editInput = document.createElement("input");
    editInput.type = "text";
    editInput.className = "task-edit-input";
    editInput.value = task.text;
    editInput.maxLength = 160;
    editInput.setAttribute("aria-label", `Edit task "${task.text}"`);
    li.appendChild(editInput);
  } else {
    const textSpan = document.createElement("span");
    textSpan.className = "task-text";
    textSpan.textContent = task.text;
    textSpan.title = "Double-click to edit";
    li.appendChild(textSpan);
  }

  // Delete button
  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "task-delete";
  deleteBtn.dataset.action = "delete";
  deleteBtn.setAttribute("aria-label", `Delete "${task.text}"`);
  deleteBtn.title = "Delete task";
  deleteBtn.appendChild(createTrashIcon());
  li.appendChild(deleteBtn);

  return li;
}

/**
 * Update filter tabs, counter, progress bar, empty state, and Clear button.
 */
function updateSummaryUI(visibleCount) {
  const totalCount = tasks.length;
  const completedCount = tasks.filter((task) => task.done).length;
  const remainingCount = totalCount - completedCount;
  const percent = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  // Live remaining-tasks counter
  tasksCounter.textContent =
    remainingCount === 1 ? "1 task left" : `${remainingCount} tasks left`;

  // Progress bar
  progressFill.style.width = `${percent}%`;
  progressTrack.setAttribute("aria-valuenow", String(percent));
  progressLabel.textContent = `${percent}% complete`;
  progressFraction.textContent = `${completedCount} / ${totalCount} done`;

  // Active filter tab highlight
  const tabButtons = filterTabsContainer.querySelectorAll(".filter-tab");
  tabButtons.forEach((tab) => {
    const isSelected = tab.dataset.filter === currentFilter;
    tab.classList.toggle("is-active", isSelected);
    tab.setAttribute("aria-selected", String(isSelected));
  });

  // Clear completed button state
  clearCompletedBtn.disabled = completedCount === 0;

  // Empty state messaging
  if (visibleCount === 0) {
    emptyState.hidden = false;
    if (totalCount === 0) {
      emptyTitle.textContent = "Nothing here yet, add your first task!";
      emptySubtitle.textContent =
        "Press Enter to save quickly. Double-click any task later to edit it.";
    } else if (currentFilter === "active") {
      emptyTitle.textContent = "All caught up!";
      emptySubtitle.textContent = "You have no active tasks remaining right now.";
    } else {
      emptyTitle.textContent = "No completed tasks yet";
      emptySubtitle.textContent = "Check off a task above to see your progress grow.";
    }
  } else {
    emptyState.hidden = true;
  }
}

/**
 * Rebuild the entire task list DOM from the `tasks` state array.
 */
function render() {
  const filteredTasks = tasks.filter((task) => {
    if (currentFilter === "active") return !task.done;
    if (currentFilter === "done") return task.done;
    return true;
  });

  // Clear existing DOM nodes without innerHTML
  taskList.replaceChildren();

  const fragment = document.createDocumentFragment();
  filteredTasks.forEach((task) => {
    fragment.appendChild(createTaskElement(task));
  });
  taskList.appendChild(fragment);

  updateSummaryUI(filteredTasks.length);

  // Focus inline edit input if a task is being edited
  if (editingId !== null) {
    const activeEditInput = taskList.querySelector(".task-edit-input");
    if (activeEditInput) {
      activeEditInput.focus();
      activeEditInput.select();
    }
  }

  // Reset single-render animation flag
  newlyAddedId = null;
}

/* ==========================================================================
   State Mutations
   ========================================================================== */

/**
 * Generate a numeric task ID based on Date.now(), avoiding collisions on rapid adds.
 */
function generateTaskId() {
  const now = Date.now();
  const maxExisting = tasks.reduce((max, task) => (task.id > max ? task.id : max), 0);
  return now > maxExisting ? now : maxExisting + 1;
}

/**
 * Add a new task to the state array, persist, and re-render.
 */
function addTask(rawText) {
  const trimmed = rawText.trim();
  if (!trimmed) {
    showValidationError("Please enter a task before adding.");
    return false;
  }

  clearValidationError();

  const newTask = {
    id: generateTaskId(),
    text: trimmed,
    done: false,
  };

  tasks.push(newTask);
  newlyAddedId = newTask.id;

  // If user is viewing "Done" only, switch to "All" so the new task is visible
  if (currentFilter === "done") {
    currentFilter = "all";
    saveFilter(currentFilter);
  }

  save();
  render();
  return true;
}

/**
 * Toggle a task's `done` state by id.
 */
function toggleTask(id) {
  const target = tasks.find((task) => task.id === id);
  if (!target) return;

  target.done = !target.done;
  save();
  render();
}

/**
 * Delete a task by id with smooth slide-out transition, saving immediately.
 */
function deleteTask(id, listItem) {
  if (listItem && listItem.classList.contains("is-deleting")) {
    return;
  }

  tasks = tasks.filter((task) => task.id !== id);
  if (editingId === id) {
    editingId = null;
  }
  save();

  const prefersReducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (listItem && !prefersReducedMotion) {
    listItem.classList.add("is-deleting");
    window.setTimeout(() => {
      render();
    }, 190);
  } else {
    render();
  }
}

/**
 * Clear all completed tasks.
 */
function clearCompletedTasks() {
  const hasCompleted = tasks.some((task) => task.done);
  if (!hasCompleted) return;

  tasks = tasks.filter((task) => !task.done);
  save();
  render();
}

/**
 * Save an inline edit or cancel if blank.
 */
function commitInlineEdit(id, newValue) {
  if (editingId !== id) return;

  const trimmed = newValue.trim();
  if (trimmed) {
    const target = tasks.find((task) => task.id === id);
    if (target) {
      target.text = trimmed;
      save();
    }
  }

  editingId = null;
  render();
}

function cancelInlineEdit() {
  if (editingId === null) return;
  editingId = null;
  render();
}

/* ==========================================================================
   Validation & Header Helpers
   ========================================================================== */

function showValidationError(message) {
  formFeedback.textContent = message;
  formFeedback.classList.add("is-visible");

  // Re-trigger shake animation cleanly on repeated invalid submissions
  inputGroup.classList.remove("is-invalid");
  void inputGroup.offsetWidth;
  inputGroup.classList.add("is-invalid");

  todoInput.focus();
}

function clearValidationError() {
  formFeedback.textContent = "";
  formFeedback.classList.remove("is-visible");
  inputGroup.classList.remove("is-invalid");
}

function updateHeaderDateAndGreeting() {
  const now = new Date();
  const hour = now.getHours();

  let greeting = "Good evening";
  if (hour < 12) {
    greeting = "Good morning";
  } else if (hour < 18) {
    greeting = "Good afternoon";
  }
  greetingText.textContent = greeting;

  const formattedDate = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(now);

  todayDateEl.textContent = formattedDate;
  todayDateEl.setAttribute("datetime", now.toISOString().slice(0, 10));
}

/* ==========================================================================
   Event Listeners
   ========================================================================== */

// 1. Add task via <form> submit (handles both button click and Enter key)
todoForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (addTask(todoInput.value)) {
    todoInput.value = "";
    todoInput.focus();
  }
});

// Clear validation state as soon as user starts typing valid text
todoInput.addEventListener("input", () => {
  if (todoInput.value.trim().length > 0) {
    clearValidationError();
  }
});

// 2. Single delegated click listener on <ul> checking `data-action`
taskList.addEventListener("click", (event) => {
  const actionBtn = event.target.closest("[data-action]");
  if (!actionBtn || !taskList.contains(actionBtn)) return;

  const listItem = actionBtn.closest("li[data-id]");
  if (!listItem) return;

  const id = Number(listItem.dataset.id);
  const action = actionBtn.dataset.action;

  if (action === "toggle") {
    toggleTask(id);
  } else if (action === "delete") {
    deleteTask(id, listItem);
  }
});

// 3. Double-click on task text to edit inline
taskList.addEventListener("dblclick", (event) => {
  const textEl = event.target.closest(".task-text");
  if (!textEl || !taskList.contains(textEl)) return;

  const listItem = textEl.closest("li[data-id]");
  if (!listItem) return;

  editingId = Number(listItem.dataset.id);
  render();
});

// Handle Enter (save) and Escape (cancel) while editing inline
taskList.addEventListener("keydown", (event) => {
  if (!event.target.classList.contains("task-edit-input")) return;

  const listItem = event.target.closest("li[data-id]");
  if (!listItem) return;
  const id = Number(listItem.dataset.id);

  if (event.key === "Enter") {
    event.preventDefault();
    commitInlineEdit(id, event.target.value);
  } else if (event.key === "Escape") {
    event.preventDefault();
    cancelInlineEdit();
  }
});

// Save inline edit on blur if user clicks elsewhere
taskList.addEventListener("focusout", (event) => {
  if (editingId === null) return;
  if (!event.target.classList.contains("task-edit-input")) return;

  const listItem = event.target.closest("li[data-id]");
  if (!listItem) return;
  const id = Number(listItem.dataset.id);

  commitInlineEdit(id, event.target.value);
});

// 4. Filter tabs delegation
filterTabsContainer.addEventListener("click", (event) => {
  const tab = event.target.closest(".filter-tab[data-filter]");
  if (!tab) return;

  const nextFilter = tab.dataset.filter;
  if (!VALID_FILTERS.has(nextFilter) || nextFilter === currentFilter) return;

  currentFilter = nextFilter;
  saveFilter(currentFilter);
  render();
});

// 5. Clear completed tasks
clearCompletedBtn.addEventListener("click", clearCompletedTasks);

// 6. Theme toggle
themeToggleBtn.addEventListener("click", () => {
  const currentTheme = document.documentElement.getAttribute("data-theme");
  const nextTheme = currentTheme === "dark" ? "light" : "dark";
  applyTheme(nextTheme, true);
});

/* ==========================================================================
   App Start-Up
   ========================================================================== */

updateHeaderDateAndGreeting();
loadTheme();
loadFilter();
load();
render();
