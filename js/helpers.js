
import { state, ROUND_TITLES } from "./state.js";

export function generateID() {
    return crypto.randomUUID();
}

export function getRoundTitle(roundNumber) {
    return ROUND_TITLES[roundNumber - 1] ?? "Unknown";
}

export function formatMoney(pence) {
    return new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: "GBP"
    }).format(pence / 100);
}

export function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}

export function findPlayerByID(id) {
    return state.players.find(player => player.id === id);
}

export function findTournamentByID(id) {
    return state.tournaments.find(
        tournament => tournament.id === id
    );
}

export function findGameByID(id) {
    return state.games.find(game => game.id === id);
}

export function getPotContribution(score) {
    if (score <= 49) return 20;
    if (score <= 100) return 40;

    return 50;
}
