
import {
    openDatabase,
    getAll,
    saveRecord
} from "./storage.js";

import {
    state,
    app,
    setRenderFunction,
    GAME_RULES
} from "./state.js";

import {
    escapeHTML,
    findPlayerByID
} from "./helpers.js";

import {
    renderPlayers,
    addPlayer,
    editPlayer,
    topUpPlayer,
    withdrawFromPlayer,
    deletePlayer
} from "./players.js";

import {
    renderNewTournament,
    createTournament,
    renderTournament,
    renderAllTournaments,
    getSortedTournaments
} from "./tournaments.js";

import {
    startGame,
    renderGame,
    submitRound,
    editRound
} from "./games.js";

import {
    renderTransactions,
    deleteGame,
    deleteTournament
} from "./finances.js";

import {
    renderStatistics
} from "./statistics.js";

import {
    renderBackup,
    exportBackup,
    chooseBackupFile,
    restoreBackupFile,
    resetAllData,
} from "./backup.js";

// ==================================================
// LOAD DATA
// ==================================================

async function refreshData() {

    state.players = await getAll("players");
    state.tournaments = await getAll("tournaments");
    state.games = await getAll("games");

    // Support player profiles created by the previous version
    for (const player of state.players) {

        if (player.initialBalance === undefined) {
            player.initialBalance = player.balance;
            await saveRecord("players", player);
        }
    }

    render();
}

// ==================================================
// NAVIGATION
// ==================================================

function updateNavigation() {

    document.querySelectorAll(".main-nav button").forEach(button => {

        button.classList.toggle(
            "active",
            button.dataset.view === state.view
        );

    });

}

let navigationInitialized = false;
let handlingPopState = false;

function render() {

    const navigationState = {
        view: state.view,
        activeTournamentId: state.activeTournamentId ?? null,
        activeGameId: state.activeGameId ?? null
    };

    if (!navigationInitialized) {
        history.replaceState(navigationState, "");
        navigationInitialized = true;
    }
    else if (!handlingPopState) {

        const current = history.state;

        if (
            !current ||
            current.view !== navigationState.view ||
            current.activeTournamentId !== navigationState.activeTournamentId ||
            current.activeGameId !== navigationState.activeGameId
        ) {
            history.pushState(navigationState, "");
        }
    }

    updateNavigation();

    switch (state.view) {

        case "home":
            renderHome();
            break;
        case "tournaments":
            renderAllTournaments();
            break;
        case "players":
            renderPlayers();
            break;
        case "statistics":
            renderStatistics();
            break;
        case "new-tournament":
            renderNewTournament();
            break;
        case "tournament":
            renderTournament();
            break;
        case "game":
            renderGame();
            break;
        case "transactions":
            renderTransactions();
            break;
        case "backup":
            renderBackup();
            break;
        default:
            renderHome();
    }

    handlingPopState = false;
}

setRenderFunction(render);

// ==================================================
// HOME SCREEN
// ==================================================

function renderHome() {

    const mostRecentTournament = getSortedTournaments()[0];

    const gameCount = mostRecentTournament
        ? state.games.filter(
            game => game.tournamentId === mostRecentTournament.id
        ).length
        : 0;

    const names = mostRecentTournament
        ? mostRecentTournament.playerIds.map(
            id => findPlayerByID(id)?.name ?? "Unknown player"
        )
        : [];

    app.innerHTML = `
        <section class="page-heading">
            <h2>Overview</h2>
        </section>

        <section class="summary-grid">

            <article class="summary-card">
                <h3>Registered Players</h3>
                <p class="summary-number">${state.players.length}</p>
            </article>

            <article class="summary-card">
                <h3>Tournaments</h3>
                <p class="summary-number">${state.tournaments.length}</p>
            </article>

            <article class="summary-card">
                <h3>Games Played</h3>
                <p class="summary-number">${state.games.length}</p>
            </article>

        </section>

        <section class="content-section">

            <div class="section-heading">
                <h3>Most Recent Tournament</h3>

                <button data-view="tournaments">
                    View All Tournaments
                </button>
            </div>

            ${
                !mostRecentTournament
                ? `
                    <p class="empty-message">
                        You haven't created any tournaments yet.
                    </p>
                `
                : `
                    <article class="tournament-card">

                        <div>
                            <h4>${escapeHTML(mostRecentTournament.name)}</h4>
                            <p>${names.map(escapeHTML).join(", ")}</p>
                            <small>
                                ${gameCount} ${gameCount === 1 ? "game" : "games"} played
                            </small>
                        </div>

                        <button
                            data-action="open-tournament"
                            data-id="${escapeHTML(mostRecentTournament.id)}">
                            Open
                        </button>

                    </article>
                `
            }

        </section>
    `;
}

// ==================================================
// EVENT HANDLING
// ==================================================
document.addEventListener("click", async event => {

    const viewButton = event.target.closest("[data-view]");

    if (viewButton) {

        state.view = viewButton.dataset.view;
        state.editingPlayerId = null;

        render();
        return;
    }

    const actionButton = event.target.closest("[data-action]");

    if (!actionButton) return;

    const action = actionButton.dataset.action;
    const id = actionButton.dataset.id;

    try {

        if (action === "open-tournament") {
            state.activeTournamentId = id;
            state.view = "tournament";
            render();
        }
        else if (action === "start-game") {
            await startGame(id);
        }
        else if (action === "open-game") {
            state.activeGameId = id;
            state.view = "game";
            render();
        }
        else if (action === "back-to-tournament") {
            state.activeTournamentId = id;
            state.view = "tournament";
            render();
        }
        else if (action === "edit-player") {
            state.editingPlayerId = id;
            render();
        }
        else if (action === "cancel-edit") {
            state.editingPlayerId = null;
            render();
        }
        else if (action === "edit-round") {
            state.editingRoundNumber = Number(
                actionButton.dataset.roundNumber
            );
            render();
        }
        else if (action === "cancel-edit-round") {
            state.editingRoundNumber = null;
            render();
        }
        else if (action === "delete-game") {
            await deleteGame(id);
        }
        else if (action === "delete-tournament") {
            await deleteTournament(id);
        }
        else if (action === "delete-player") {
            await deletePlayer(id);
        }
        else if (action === "export-backup") {
            await exportBackup();
        }
        else if (action === "choose-backup") {
            await chooseBackupFile();
        }
        else if (action === "reset-all-data") {
            await resetAllData();
        }
        else if (action === "clear-transaction-filters") {
            state.transactionPlayerFilter = "all";
            state.transactionTypeFilter = "all";
            state.transactionTournamentFilter = "all";
            state.transactionDateFromFilter = "";
            state.transactionDateToFilter = "";
            state.transactionGameFilter = "all";

            renderTransactions();
        }

    } catch (error) {

        console.error("Action failed:", error);
        alert("Something went wrong. Check the browser console.");
    }
});

document.addEventListener("submit", async event => {

    event.preventDefault();

    const form = event.target;

    try {

        if (form.id === "add-player-form") {
            await addPlayer(form);
        }

        else if (form.id === "top-up-form") {
            await topUpPlayer(form);
        }
        else if (form.id === "withdrawal-form") {
            await withdrawFromPlayer(form);
        }

        else if (form.id === "new-tournament-form") {
            await createTournament(form);
        }

        else if (form.id === "round-form") {
            await submitRound(form);
        }
        else if (form.id === "edit-round-form") {
            await editRound(form);
        }
        else if (form.classList.contains("edit-player-form")) {
            await editPlayer(form);
        }
        else if (form.id === "transaction-filter-form") {

            const dateFrom = form.elements.dateFrom.value;
            const dateTo = form.elements.dateTo.value;

            if (dateFrom && dateTo && dateFrom > dateTo) {
                alert("The 'From' date cannot be later than the 'To' date.");
                return;
            }

            state.transactionPlayerFilter = form.elements.player.value;
            state.transactionTypeFilter = form.elements.type.value;
            state.transactionTournamentFilter = form.elements.tournament.value;
            state.transactionDateFromFilter = dateFrom;
            state.transactionDateToFilter = dateTo;

            const selectedGame = form.elements.game.value;

            const selectedGameRecord = state.games.find(
                game => game.id === selectedGame
            );

            if (
                selectedGame !== "all" &&
                (
                    !selectedGameRecord ||
                    (
                        state.transactionTournamentFilter !== "all" &&
                        selectedGameRecord.tournamentId !== state.transactionTournamentFilter
                    )
                )
            ) {
                state.transactionGameFilter = "all";
            } else {
                state.transactionGameFilter = selectedGame;
            }

            renderTransactions();
        }

    } catch (error) {

        console.error("Form submission failed:", error);
        alert("Something went wrong. Check the browser console.");
    }
});

document.addEventListener("change", async event => {

    if (event.target.id === "backup-file-input") {

        const file = event.target.files?.[0];

        if (file) {
            await restoreBackupFile(file);
        }

        // Allow the same file to be selected again later.
        event.target.value = "";
        return;
    }

    // Statistics tournament filter
    if (event.target.id === "statistics-tournament-filter") {

        state.statisticsTournamentFilter = event.target.value;
        renderStatistics();
        return;
    }

    if (event.target.id !== "round-winner") return;

    const form = event.target.closest("form");
    const winnerId = event.target.value;

    // Unlock all score fields and restore the normal score limits
    form.querySelectorAll(".score-input").forEach(input => {

        // If this was previously the winner, give them a valid
        // non-winner score instead of leaving them on zero
        if (input.readOnly && input.value === "0") {
            input.value = 2;
        }

        input.readOnly = false;
        input.min = GAME_RULES.minimumLosingScore;
        input.max = GAME_RULES.maximumScore;
    });

    // Set the new winner's score to zero
    if (winnerId) {

        const winnerInput = document.getElementById(
            `score-${winnerId}`
        );

        if (winnerInput) {
            winnerInput.value = 0;
            winnerInput.min = 0;
            winnerInput.max = 0;
            winnerInput.readOnly = true;
        }
    }
});

window.addEventListener("popstate", event => {

    if (!event.state) return;

    handlingPopState = true;

    state.view = event.state.view;
    state.activeTournamentId = event.state.activeTournamentId;
    state.activeGameId = event.state.activeGameId;

    state.editingPlayerId = null;
    state.editingRoundNumber = null;

    render();
});

// ==================================================
// START APPLICATION
// ==================================================

async function startApplication() {

    try {

        await openDatabase();
        await refreshData();

        console.log("Family Card Tracker loaded successfully!");

    } catch (error) {

        console.error("Application startup failed:", error);

        app.innerHTML = `
            <p class="error-message">
                Unable to load the application database.
                Check the browser console for details.
            </p>
        `;
    }
}

startApplication();

// Register the service worker for offline functionality.
if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./service-worker.js")
        .catch(error => {
            console.error("Service worker registration failed:", error);
        });
}