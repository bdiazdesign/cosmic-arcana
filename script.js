// ============================================================
//  Cosmic Arcana — script.js
//  Framework-free vanilla JS. All state lives in `state`.
// ============================================================


// ─── State ──────────────────────────────────────────────────

const state = {
  cards: [],             // source-of-truth array; order reflects current grid
  shuffled: false,       // true after the hero button has been used at least once
  flippedCards: new Set(), // Set of card IDs that have been revealed (flipped)
};


// ─── Utilities ──────────────────────────────────────────────

function $(id) {
  return document.getElementById(id);
}

// Fisher-Yates shuffle — returns a new array, does not mutate in place
function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}


// ─── Data ───────────────────────────────────────────────────

async function loadCards() {
  try {
    const res = await fetch("./data/cards.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.cards = await res.json();
    renderCards();
  } catch (err) {
    console.error("Failed to load cards:", err);
  }
}


// ─── Rendering ──────────────────────────────────────────────

/**
 * Build a single <li> card element for the given card data.
 * Attaches click + keyboard handlers for flip interaction.
 */
function buildCardEl(card) {
  const li = document.createElement("li");

  li.className = "card";
  li.setAttribute("role", "button");
  li.setAttribute("tabindex", "0");
  li.setAttribute("aria-pressed", String(state.flippedCards.has(card.id)));
  li.setAttribute(
    "aria-label",
    `${card.name}. ${state.flippedCards.has(card.id) ? "Revealed." : "Click or press Enter to reveal."}`
  );
  li.dataset.id = card.id;

  li.innerHTML = `
    <div class="card__inner">
      <div class="card__face card__front">
        <span class="card__symbol" aria-hidden="true">${card.symbol}</span>
        <span class="card__name">${card.name}</span>
        <span class="card__arcana">${card.arcana} Arcana</span>
      </div>
      <div class="card__face card__back">
        <p class="card__keywords">${card.keywords.join(" · ")}</p>
        <p class="card__meaning">${card.meaning}</p>
      </div>
    </div>
  `;

  // Restore flip state across re-renders (e.g. after reorder)
  if (state.flippedCards.has(card.id)) {
    li.classList.add("card--flipped");
  }

  li.addEventListener("click", () => flipCard(li, card.id));
  li.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      flipCard(li, card.id);
    }
  });

  return li;
}

/**
 * Render the full card grid from state.cards.
 * Pass `animate: true` for the staggered entrance animation.
 */
function renderCards(animate = false) {
  const grid = $("card-grid");
  if (!grid) return;

  grid.innerHTML = "";

  const fragment = document.createDocumentFragment();

  state.cards.forEach((card, index) => {
    const li = buildCardEl(card);

    if (animate) {
      li.classList.add("card--entering");
      li.style.setProperty("--enter-delay", `${index * 80}ms`);
      li.addEventListener(
        "animationend",
        () => {
          li.classList.remove("card--entering");
          li.style.removeProperty("--enter-delay");
        },
        { once: true }
      );
    }

    fragment.appendChild(li);
  });

  grid.appendChild(fragment);
}


// ─── Flip Logic ─────────────────────────────────────────────

function flipCard(el, cardId) {
  const isFlipped = state.flippedCards.has(cardId);

  if (isFlipped) {
    state.flippedCards.delete(cardId);
    el.classList.remove("card--flipped");
    el.setAttribute("aria-pressed", "false");
    el.setAttribute("aria-label", `${getCardName(cardId)}. Click or press Enter to reveal.`);
  } else {
    state.flippedCards.add(cardId);
    el.classList.add("card--flipped");
    el.setAttribute("aria-pressed", "true");
    el.setAttribute("aria-label", `${getCardName(cardId)}. Revealed.`);
  }

  if (state.flippedCards.size === state.cards.length) {
    // All cards are revealed — reorder chronologically by ID after the last flip settles
    setTimeout(reorderChronologically, 700);
  }
}

function getCardName(cardId) {
  return state.cards.find((c) => c.id === cardId)?.name ?? "Card";
}

/**
 * After all cards are revealed, sort back to original chronological order by ID.
 * Re-renders with a stagger animation so the rearrangement is visible.
 */
function reorderChronologically() {
  state.cards = [...state.cards].sort((a, b) => a.id - b.id);
  renderCards(true);
}


// ─── Hero Button ────────────────────────────────────────────

/**
 * "Explore the Deck" button handler:
 *   1. Smooth-scroll to the deck section
 *   2. Shuffle state.cards
 *   3. Clear any existing flipped state
 *   4. Re-render with staggered entrance animation
 */
function handleHeroButton() {
  const deckSection = document.getElementById("deck");
  deckSection?.scrollIntoView({ behavior: "smooth" });

  state.cards = shuffleArray(state.cards);
  state.shuffled = true;
  state.flippedCards.clear();

  // Delay render slightly so the scroll animation has started before cards appear
  setTimeout(() => renderCards(true), 400);
}


// ─── Init ───────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", () => {
  loadCards();

  const shuffleBtn = $("shuffle-btn");
  shuffleBtn?.addEventListener("click", handleHeroButton);

  const yearEl = $("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();
});
