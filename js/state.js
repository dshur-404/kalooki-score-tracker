
export const state = {
    players: [],
    tournaments: [],
    games: [],
    view: "home",
    activeTournamentId: null,
    activeGameId: null,
    editingPlayerId: null,
    editingRoundNumber: null,

    transactionPlayerFilter: "all",
    transactionTypeFilter: "all",
    transactionTournamentFilter: "all",
    transactionGameFilter: "all",
    transactionDateFromFilter: "",
    transactionDateToFilter: ""
};

export const app = document.getElementById("app");

export const ROUND_TITLES = [
    "Red",
    "Orange",
    "Yellow",
    "Green",
    "Blue",
    "Indigo",
    "Violet"
];

// Allows other modules to trigger a re-render
// without importing app.js and creating circular imports.
let renderFunction = null;

export function setRenderFunction(callback) {
    renderFunction = callback;
}

export function renderApp() {
    if (renderFunction) {
        renderFunction();
    }
}
