
import {
    getAll,
    commitDeletion
} from "./storage.js";

import {
    state,
    app,
    renderApp
} from "./state.js";

import {
    formatMoney,
    escapeHTML,
    findPlayerByID,
    findTournamentByID,
    findGameByID
} from "./helpers.js";

// ==================================================
// TRANSACTION HISTORY
// ==================================================

export function getTransactionTypeLabel(type) {
    const labels = {
        "initial-wallet-funding": "Initial wallet funding",
        "wallet-top-up": "Wallet top-up",
        "wallet-withdrawal": "Wallet withdrawal",
        "game-entry-contribution": "Game entry contribution",
        "round-pot-contribution": "Round pot contribution",
        "round-winner-payment": "Round winner payment",
        "game-pot-payout": "Game pot payout"
    };

    return labels[type] ?? type.replaceAll("-", " ");
}

export async function renderTransactions() {
    app.innerHTML = `
        <section class="page-heading">
            <h2>Transaction History</h2>
            <p>A complete record of wallet activity.</p>
        </section>
        <section class="content-section">
            <p>Loading transactions...</p>
        </section>
    `;

    const transactions = await getAll("transactions");

    transactions.sort((a, b) =>
        new Date(b.createdAt) - new Date(a.createdAt)
    );

    const playerFilter = state.transactionPlayerFilter ?? "all";
    const typeFilter = state.transactionTypeFilter ?? "all";
    const tournamentFilter = state.transactionTournamentFilter ?? "all";
    const gameFilter = state.transactionGameFilter ?? "all";
    const dateFromFilter = state.transactionDateFromFilter ?? "";
    const dateToFilter = state.transactionDateToFilter ?? "";

    const getLocalDate = timestamp => {
        const date = new Date(timestamp);

        if (Number.isNaN(date.getTime())) return "";

        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    };

    const filteredTransactions = transactions.filter(transaction => {
        const involvesPlayer =
            transaction.playerId === playerFilter ||
            transaction.fromPlayerId === playerFilter ||
            transaction.toPlayerId === playerFilter;

        const matchesPlayer =
            playerFilter === "all" || involvesPlayer;

        const matchesType =
            typeFilter === "all" || transaction.type === typeFilter;

        const matchesTournament =
            tournamentFilter === "all" ||
            transaction.tournamentId === tournamentFilter;

        const matchesGame =
            gameFilter === "all" ||
            transaction.gameId === gameFilter;

        const transactionDate = getLocalDate(transaction.createdAt);

        const matchesDateFrom =
            !dateFromFilter ||
            (transactionDate && transactionDate >= dateFromFilter);

        const matchesDateTo =
            !dateToFilter ||
            (transactionDate && transactionDate <= dateToFilter);

        return matchesPlayer &&
            matchesType &&
            matchesTournament &&
            matchesGame &&
            matchesDateFrom &&
            matchesDateTo;
    });

    const playerName = id => {
        if (!id) return "Game pot";

        const player = findPlayerByID(id);
        return player ? player.name : `Unknown player (${id})`;
    };

    const getTransactionDetails = transaction => {
        if (transaction.playerId) {
            const name = playerName(transaction.playerId);

            if (
                transaction.type === "wallet-top-up" ||
                transaction.type === "initial-wallet-funding"
            ) {
                return `External funds → ${name}`;
            }

            if (transaction.type === "wallet-withdrawal") {
                return `${name} → External funds`;
            }
        }

        return `${playerName(transaction.fromPlayerId)} → ${playerName(transaction.toPlayerId)}`;
    };

    const availableGames = state.games
        .filter(game =>
            tournamentFilter === "all" ||
            game.tournamentId === tournamentFilter
        )
        .sort((a, b) => a.gameNumber - b.gameNumber);

    app.innerHTML = `
        <section class="page-heading">
            <h2>Transaction History</h2>
            <p>A complete record of wallet activity.</p>
        </section>

        <section class="content-section">
            <h3>Filters</h3>

            <form id="transaction-filter-form" class="filter-form">

                <div class="form-group">
                    <label for="transaction-player-filter">Player</label>
                    <select id="transaction-player-filter" name="player">
                        <option value="all">All players</option>
                        ${state.players.map(player => `
                            <option value="${escapeHTML(player.id)}"
                                ${playerFilter === player.id ? "selected" : ""}>
                                ${escapeHTML(player.name)}
                            </option>
                        `).join("")}
                    </select>
                </div>

                <div class="form-group">
                    <label for="transaction-type-filter">Transaction type</label>
                    <select id="transaction-type-filter" name="type">
                        <option value="all">All transaction types</option>
                        ${[...new Set(transactions.map(t => t.type))].sort().map(type => `
                            <option value="${escapeHTML(type)}"
                                ${typeFilter === type ? "selected" : ""}>
                                ${escapeHTML(getTransactionTypeLabel(type))}
                            </option>
                        `).join("")}
                    </select>
                </div>

                <div class="form-group">
                    <label for="transaction-tournament-filter">Tournament</label>
                    <select id="transaction-tournament-filter" name="tournament">
                        <option value="all">All tournaments</option>
                        ${state.tournaments.map(tournament => `
                            <option value="${escapeHTML(tournament.id)}"
                                ${tournamentFilter === tournament.id ? "selected" : ""}>
                                ${escapeHTML(tournament.name)}
                            </option>
                        `).join("")}
                    </select>
                </div>

                <div class="form-group">
                    <label for="transaction-game-filter">Game</label>
                    <select id="transaction-game-filter" name="game">
                        <option value="all">All games</option>
                        ${availableGames.map(game => `
                            <option value="${escapeHTML(game.id)}"
                                ${gameFilter === game.id ? "selected" : ""}>
                                Game ${game.gameNumber}
                            </option>
                        `).join("")}
                    </select>
                </div>

                <div class="form-group">
                    <label for="transaction-date-from">From date</label>
                    <input
                        type="date"
                        id="transaction-date-from"
                        name="dateFrom"
                        value="${escapeHTML(dateFromFilter)}">
                </div>

                <div class="form-group">
                    <label for="transaction-date-to">To date</label>
                    <input
                        type="date"
                        id="transaction-date-to"
                        name="dateTo"
                        value="${escapeHTML(dateToFilter)}">
                </div>

                <button type="submit">Apply Filters</button>

                <button
                    type="button"
                    class="secondary-button"
                    data-action="clear-transaction-filters">
                    Clear Filters
                </button>

            </form>
        </section>

        <section class="content-section">
            <h3>Transactions (${filteredTransactions.length})</h3>

            ${filteredTransactions.length === 0 ? `
                <p>No transactions found matching these filters.</p>
            ` : `
                <div class="transaction-list">

                    ${filteredTransactions.map(transaction => {
                        const game = transaction.gameId
                            ? findGameByID(transaction.gameId)
                            : null;

                        const tournament = transaction.tournamentId
                            ? findTournamentByID(transaction.tournamentId)
                            : null;

                        const gameDescription = game
                            ? [
                                tournament?.name ?? "Unknown tournament",
                                `Game ${game.gameNumber}`,
                                transaction.roundNumber
                                    ? `Round ${transaction.roundNumber}`
                                    : null
                            ].filter(Boolean).join(" – ")
                            : tournament
                                ? tournament.name
                                : "Not associated with a tournament";

                        const date = transaction.createdAt
                            ? new Date(transaction.createdAt).toLocaleString("en-GB")
                            : "Unknown date";

                        const isIncoming =
                            Boolean(transaction.toPlayerId) ||
                            transaction.type === "wallet-top-up" ||
                            transaction.type === "initial-wallet-funding";

                        const amountClass = isIncoming
                            ? "positive-transaction"
                            : "negative-transaction";

                        const amountPrefix = isIncoming ? "+" : "-";

                        return `
                            <article class="transaction-card">

                                <div class="transaction-info">
                                    <h4>${escapeHTML(getTransactionTypeLabel(transaction.type))}</h4>
                                    <p>${escapeHTML(getTransactionDetails(transaction))}</p>
                                    <small>${escapeHTML(date)}</small>
                                    <small>${escapeHTML(gameDescription)}</small>
                                </div>

                                <strong class="transaction-amount ${amountClass}">
                                    ${amountPrefix}${formatMoney(transaction.amount)}
                                </strong>

                            </article>
                        `;
                    }).join("")}

                </div>
            `}
        </section>
    `;
}

// ==================================================
// GAME AND TOURNAMENT DELETION
// ==================================================

async function reverseAndDeleteGames(gameIds, tournamentId = null) {

    const allTransactions = await getAll("transactions");

    const gameTransactions = allTransactions.filter(
        transaction => gameIds.includes(transaction.gameId)
    );

    const updatedPlayers = state.players.map(player => ({
        ...player
    }));

    const playerMap = new Map(
        updatedPlayers.map(player => [player.id, player])
    );

    for (const transaction of gameTransactions) {

        const amount = Number(transaction.amount);

        if (!Number.isInteger(amount) || amount < 0) {
            alert("A game contains an invalid financial transaction. Deletion cancelled.");
            return false;
        }

        if (transaction.fromPlayerId) {

            const player = playerMap.get(transaction.fromPlayerId);

            if (!player) {
                alert(
                    `Cannot reverse a transaction: player ` +
                    `${transaction.fromPlayerId} could not be found.`
                );
                return false;
            }

            player.balance += amount;
        }

        if (transaction.toPlayerId) {

            const player = playerMap.get(transaction.toPlayerId);

            if (!player) {
                alert(
                    `Cannot reverse a transaction: player ` +
                    `${transaction.toPlayerId} could not be found.`
                );
                return false;
            }

            player.balance -= amount;
        }
    }

    const insufficientPlayer = updatedPlayers.find(
        player => player.balance < 0
    );

    if (insufficientPlayer) {

        alert(
            `Cannot delete these games because reversing their transactions ` +
            `would leave ${insufficientPlayer.name}'s wallet negative.\n\n` +
            `Their balance after reversal would be ` +
            `${formatMoney(insufficientPlayer.balance)}.\n\n` +
            `This may be because they have already spent winnings from these games.`
        );

        return false;
    }

    const deleteTransactionIds = gameTransactions.map(
        transaction => transaction.id
    );

    await commitDeletion({
        players: updatedPlayers,
        gameIds,
        deleteTransactionIds,
        tournamentId
    });

    state.players = updatedPlayers;

    state.games = state.games.filter(
        game => !gameIds.includes(game.id)
    );

    if (tournamentId) {
        state.tournaments = state.tournaments.filter(
            tournament => tournament.id !== tournamentId
        );
    }

    return true;
}

export async function deleteGame(gameId) {

    const game = findGameByID(gameId);

    if (!game) {
        alert("Game not found.");
        return;
    }

    const confirmed = confirm(
        `Are you sure you want to delete Game ${game.gameNumber}?\n\n` +
        `All rounds, payments and pot contributions from this game will be reversed.`
    );

    if (!confirmed) return;

    const success = await reverseAndDeleteGames([gameId]);

    if (!success) return;

    state.activeGameId = null;
    state.view = "tournament";

    renderApp();

    alert("Game deleted and all associated transactions reversed.");
}

export async function deleteTournament(tournamentId) {

    const tournament = findTournamentByID(tournamentId);

    if (!tournament) {
        alert("Tournament not found.");
        return;
    }

    const tournamentGames = state.games.filter(
        game => game.tournamentId === tournamentId
    );

    const confirmed = confirm(
        `Are you sure you want to delete "${tournament.name}"?\n\n` +
        `${tournamentGames.length} game(s) and all their rounds will be deleted.\n\n` +
        `All associated game transactions will be reversed. ` +
        `Wallet top-ups and withdrawals will be preserved.`
    );

    if (!confirmed) return;

    const gameIds = tournamentGames.map(game => game.id);

    const success = await reverseAndDeleteGames(
        gameIds,
        tournamentId
    );

    if (!success) return;

    state.activeTournamentId = null;
    state.activeGameId = null;
    state.view = "home";

    renderApp();

    alert("Tournament deleted and all associated game transactions reversed.");
}
