
export const GAME_RULES = Object.freeze({
    roundCount: 7,
    entryFeePence: 50,
    normalWinnerPaymentPence: 50,
    allDownWinnerPaymentPence: 100,
    minimumLosingScore: 2,
    maximumScore: 200,
    potContributionBands: [
        { maximumScore: 49, amountPence: 20 },
        { maximumScore: 100, amountPence: 40 },
        { maximumScore: Infinity, amountPence: 50 }
    ]
});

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
    "Set of 3 & Run of 3 (S3R3)",
    "Two Sets of 3 (2S3)",
    "Two Runs of 3 (2R3)",
    "Set of 4 & Run of 4 (S4R4)",
    "Two Sets of 4 (2S4)",
    "Two Runs of 4 (2R4)",
    "Kalooki (All-down)"
];

export const TWO_PLAYER_ROUND_TITLES = [
    "Set or Run of 3 (ANY3)",
    "Set of 3 (S3)",
    "Run of 3 (R3)",
    "Set or Run of 4 (ANY4)",
    "Set of 4 (S4)",
    "Run of 4 (R4)",
    "Kalooki (All-down)"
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
