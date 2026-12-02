import {
    state,
    ROUND_TITLES,
    TWO_PLAYER_ROUND_TITLES,
    GAME_RULES
} from "./state.js";

const currencyFormatter = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP"
});

const HTML_ENTITIES = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
};

export function generateID() {
    return crypto.randomUUID();
}

export function getRoundTitle(roundNumber, playerCount) {
    const titles = playerCount === 2
        ? TWO_PLAYER_ROUND_TITLES
        : ROUND_TITLES;

    return titles[roundNumber - 1] ?? "Unknown";
}

export function formatMoney(pence) {
    return currencyFormatter.format(pence / 100);
}

export function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => HTML_ENTITIES[character]);
}

export function findPlayerByID(id) {
    return state.players.find(player => player.id === id);
}

export function findTournamentByID(id) {
    return state.tournaments.find(tournament => tournament.id === id);
}

export function findGameByID(id) {
    return state.games.find(game => game.id === id);
}

export function getPotContribution(score) {
    return GAME_RULES.potContributionBands.find(
        band => score <= band.maximumScore
    ).amountPence;
}

// Shared by round submission and editing so both enforce the same rules.
export function getValidatedRoundScores(formData, playerIds, winnerId) {
    const scores = {};

    for (const playerId of playerIds) {
        const rawScore = formData.get(`score_${playerId}`);
        const score = Number(rawScore);

        if (rawScore === null || rawScore.trim() === "" || !Number.isInteger(score)) {
            return { error: "Please enter a valid whole-number score for every player." };
        }

        if (playerId === winnerId && score !== 0) {
            return { error: "The round winner must have a score of zero." };
        }

        if (playerId !== winnerId && (score < GAME_RULES.minimumLosingScore || score > GAME_RULES.maximumScore)) {
            return { error: "Every non-winning player must score between 2 and 200." };
        }

        scores[playerId] = score;
    }

    return { scores };
}
