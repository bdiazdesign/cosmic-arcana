// ============================================================
//  Cosmic Arcana — script.js
//  Single-page architecture: state.currentView drives all rendering.
//  Changing a view = update state → call render() → DOM updates.
// ============================================================


// ─── State ──────────────────────────────────────────────────

const state = {
  currentView: "intro",  // "intro" | "pathSelect"
};


// ─── Navigation ─────────────────────────────────────────────

// The only way to change what's on screen. Mutates state, then re-renders.
function navigate(view) {
  state.currentView = view;
  render();
}


// ─── Render Controller ──────────────────────────────────────

// Clears #app and delegates to the correct view function.
function render() {
  const app = document.getElementById("app");
  if (!app) return;

  app.innerHTML = "";

  if (state.currentView === "intro")      renderIntro(app);
  if (state.currentView === "pathSelect") renderPathSelect(app);
}


// ─── Views ──────────────────────────────────────────────────

function renderIntro(container) {
  const section = document.createElement("section");
  section.className = "view view--intro";
  section.setAttribute("aria-labelledby", "intro-heading");

  const heading = document.createElement("h1");
  heading.id = "intro-heading";
  heading.textContent = "Consult Brooke's Universe";

  const enterBtn = document.createElement("button");
  enterBtn.className = "btn btn--primary";
  enterBtn.textContent = "Enter";
  enterBtn.addEventListener("click", () => navigate("pathSelect"));

  section.appendChild(heading);
  section.appendChild(enterBtn);
  container.appendChild(section);
}

function renderPathSelect(container) {
  const paths = [
    { id: "archetypes", label: "Archetypes"    },
    { id: "timeline",   label: "Timeline"      },
    { id: "random",     label: "Random Signal" },
  ];

  const section = document.createElement("section");
  section.className = "view view--path-select";
  section.setAttribute("aria-labelledby", "path-heading");

  const heading = document.createElement("h1");
  heading.id = "path-heading";
  heading.textContent = "Choose Your Path";

  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "Path selection");

  paths.forEach(({ id, label }) => {
    const btn = document.createElement("button");
    btn.className = "btn btn--secondary";
    btn.dataset.path = id;
    btn.textContent = label;
    btn.addEventListener("click", () => {
      // Placeholder — individual paths wired up in future iterations
      console.log(`Path selected: ${id}`);
    });
    nav.appendChild(btn);
  });

  section.appendChild(heading);
  section.appendChild(nav);
  container.appendChild(section);
}


// ─── Init ───────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", () => {
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  render();
});
