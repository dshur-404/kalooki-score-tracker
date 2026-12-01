
import {
    saveRecord
} from "./storage.js";

import {
    state,
    app,
    renderApp
} from "./state.js";

import {
    generateID,
    escapeHTML,
    formatMoney,
    findPlayerByID,
    findTournamentByID
} from "./helpers.js";


export function renderNewTournament() {

    const sortedPlayers = [...state.players].sort(
        (a, b) => a.name.localeCompare(b.name)
    );

    app.innerHTML = `
        <section class="page-heading">
            <h2>Create New Tournament</h2>
            <p>Choose a name and select the participating players.</p>
        </section>

        <section class="content-section">

            ${
                sortedPlayers.length < 2
                ? `
                    <p class="empty-message">
                        You need at least two registered players.
                    </p>

                    <button data-view="players">
                        Go to Player Management
                    </button>
                `
                : `
                    <form id="new-tournament-form">

                        <div class="form-group">
                            <label for="tournament-name">
                                Tournament name
                            </label>

                            <input
                                type="text"
                                id="tournament-name"
                                name="name"
                                maxlength="60"
                                placeholder="e.g. Christmas 2026"
                                required>
                        </div>

                        <h3>Select Players</h3>

                        <div class="player-selection">

                            ${sortedPlayers.map(player => `
                                <label class="player-option">

                                    <input
                                        type="checkbox"
                                        name="playerIds"
                                        value="${escapeHTML(player.id)}">

                                    <span>${escapeHTML(player.name)}</span>

                                    <small>${formatMoney(player.balance)}</small>

                                </label>
                            `).join("")}

                        </div>

                        <button type="submit">Create Tournament</button>

                    </form>
                `
            }

        </section>
    `;
}


export async function createTournament(form) {

    const formData = new FormData(form);

    const name = formData.get("name").trim();
    const playerIds = formData.getAll("playerIds");

    if (!name || playerIds.length < 2) {
        alert("Enter a name and select at least two players.");
        return;
    }

    const tournament = {
        id: generateID(),
        name,
        playerIds,
        createdAt: new Date().toISOString()
    };

    await saveRecord("tournaments", tournament);

    state.tournaments.push(tournament);

    state.activeTournamentId = tournament.id;
    state.view = "tournament";

    renderApp();
}


function getLastPlayedTimestamp(tournamentId) {

    const tournamentGames = state.games.filter(
        game => game.tournamentId === tournamentId
    );

    const timestamps = tournamentGames.flatMap(game => [
        game.startedAt,
        game.completedAt,
        ...(game.rounds ?? []).map(round => round.createdAt)
    ]);

    const validTimestamps = timestamps
        .map(timestamp => Date.parse(timestamp))
        .filter(timestamp => Number.isFinite(timestamp));

    return validTimestamps.length > 0
        ? Math.max(...validTimestamps)
        : null;
}


export function getSortedTournaments() {

    return [...state.tournaments].sort((a, b) => {

        const aLastPlayed = getLastPlayedTimestamp(a.id);
        const bLastPlayed = getLastPlayedTimestamp(b.id);

        // Tournaments that have been played come first
        if (aLastPlayed !== null && bLastPlayed === null) return -1;
        if (aLastPlayed === null && bLastPlayed !== null) return 1;

        // If both have been played, sort by latest activity
        if (aLastPlayed !== null && bLastPlayed !== null) {
            return bLastPlayed - aLastPlayed;
        }

        // If neither has been played, sort by creation date
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
}


export function renderAllTournaments() {

    const sortedTournaments = getSortedTournaments();

    app.innerHTML = `
        <section class="page-heading">
            <h2>All Tournaments</h2>
            <p>View and manage all tournaments.</p>
        </section>

        <section class="content-section">

            <div class="section-heading">
                <h3>${sortedTournaments.length} Saved Tournaments</h3>

                <button data-view="new-tournament">
                    + New Tournament
                </button>
            </div>

            ${
                sortedTournaments.length === 0
                ? `<p class="empty-message">
                    You haven't created any tournaments yet.
                   </p>`
                : sortedTournaments.map(tournament => {

                    const gameCount = state.games.filter(
                        game => game.tournamentId === tournament.id
                    ).length;

                    const names = tournament.playerIds.map(
                        id => findPlayerByID(id)?.name ?? "Unknown player"
                    );

                    const lastPlayed = getLastPlayedTimestamp(tournament.id);

                    return `
                        <article class="tournament-card">

                            <div>
                                <h4>${escapeHTML(tournament.name)}</h4>
                                <p>${names.map(escapeHTML).join(", ")}</p>
                                <small>
                                    ${gameCount} ${gameCount === 1 ? "game" : "games"} played
                                    ${
                                        lastPlayed !== null
                                        ? ` · Last played ${new Date(lastPlayed).toLocaleDateString("en-GB")}`
                                        : " · Not played yet"
                                    }
                                </small>
                            </div>

                            <button
                                data-action="open-tournament"
                                data-id="${escapeHTML(tournament.id)}">
                                Open
                            </button>

                        </article>
                    `;
                }).join("")
            }

        </section>
    `;
}


export function renderTournament() {

    const tournament = findTournamentByID(state.activeTournamentId);

    if (!tournament) {
        state.view = "home";
        renderApp();
        return;
    }

    const tournamentPlayers = tournament.playerIds.map(
        id => findPlayerByID(id)
    );

    const tournamentGames = state.games
        .filter(game => game.tournamentId === tournament.id)
        .sort((a, b) => a.gameNumber - b.gameNumber);

    const latestGame = tournamentGames[tournamentGames.length - 1];

    const canStartNewGame =
        !latestGame || latestGame.status === "completed";

    app.innerHTML = `
        <section class="page-heading">

            <button class="back-button" data-view="home">
                ← Back to Overview
            </button>

            <h2>${escapeHTML(tournament.name)}</h2>

            <p>
                Created:
                ${new Date(tournament.createdAt).toLocaleDateString("en-GB")}
            </p>

            <button
                class="secondary-button"
                data-action="delete-tournament"
                data-id="${escapeHTML(tournament.id)}">
                Delete Tournament
            </button>

        </section>

        <section class="content-section">

            <h3>Participating Players</h3>

            <div class="player-grid">

                ${tournamentPlayers.map(player => {

                    if (!player) {
                        return `
                            <article class="player-card">
                                Missing player profile
                            </article>
                        `;
                    }

                    return `
                        <article class="player-card">
                            <div>
                                <h4>${escapeHTML(player.name)}</h4>
                                <p class="player-balance">
                                    ${formatMoney(player.balance)}
                                </p>
                            </div>
                        </article>
                    `;
                }).join("")}

            </div>

        </section>

        <section class="content-section">

            <div class="section-heading">
                <h3>Games (${tournamentGames.length})</h3>

                <button
                    class="primary-button"
                    data-action="start-game"
                    data-id="${escapeHTML(tournament.id)}"
                    ${!canStartNewGame ? "disabled" : ""}
                >
                    Start New Game
                </button>

                ${
                    !canStartNewGame
                    ? `<p class="form-hint">
                        Complete Game ${latestGame.gameNumber} before starting another.
                    </p>`
                    : ""
                }
            </div>

            ${
                tournamentGames.length === 0
                ? `<p class="empty-message">
                    No games yet. Start your first game!
                   </p>`
                : tournamentGames.map(game => `
                    <article class="tournament-card">

                        <div>
                            <h4>Game ${game.gameNumber}</h4>

                            <p>
                                ${game.rounds.length} of 7 rounds played
                            </p>

                            <small>
                                ${
                                    game.status === "completed"
                                    ? "Completed"
                                    : game.status === "awaiting-tiebreak"
                                    ? "Awaiting tie resolution"
                                    : "In progress"
                                }
                            </small>
                        </div>

                        <div class="button-group">

                            <button
                                data-action="open-game"
                                data-id="${escapeHTML(game.id)}">
                                Open
                            </button>

                            <button
                                class="secondary-button"
                                data-action="delete-game"
                                data-id="${escapeHTML(game.id)}">
                                Delete
                            </button>

                        </div>

                    </article>
                `).join("")
            }

        </section>
    `;
}
