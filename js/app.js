
import {
    openDatabase,
    getAll,
    saveRecord,
    commitWalletUpdate,
    commitGameUpdate,
    commitDeletion
} from "./storage.js";


// ==================================================
// APPLICATION STATE
// ==================================================

const state = {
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
    transactionDateToFilter: "",
};

const app = document.getElementById("app");

const ROUND_TITLES = [
    "Red",
    "Orange",
    "Yellow",
    "Green",
    "Blue",
    "Indigo",
    "Violet"
];

// ==================================================
// GENERAL HELPERS
// ==================================================

function generateID() {
    return crypto.randomUUID();
}

function getRoundTitle(roundNumber) {
    return ROUND_TITLES[roundNumber - 1] ?? "Unknown";
}


function formatMoney(pence) {
    return new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: "GBP"
    }).format(pence / 100);
}


function escapeHTML(value) {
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


function findPlayerByID(id) {
    return state.players.find(player => player.id === id);
}


function findTournamentByID(id) {
    return state.tournaments.find(tournament => tournament.id === id);
}


function findGameByID(id) {
    return state.games.find(game => game.id === id);
}


function getPotContribution(score) {

    if (score <= 49) return 20;
    if (score <= 100) return 40;

    return 50;
}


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

function render() {

    switch (state.view) {

        case "home":
            renderHome();
            break;

        case "players":
            renderPlayers();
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

        default:
            renderHome();
    }
}


// ==================================================
// HOME SCREEN
// ==================================================

function renderHome() {

    const recentTournaments = [...state.tournaments]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    app.innerHTML = `
        <section class="page-heading">
            <h2>Overview</h2>
            <p>Welcome to your card game tracker.</p>
        </section>

        <section class="summary-grid">

            <article class="summary-card">
                <h3>Registered Players</h3>
                <p class="summary-number">${state.players.length}</p>
            </article>

            <article class="summary-card">
                <h3>Saved Tournaments</h3>
                <p class="summary-number">${state.tournaments.length}</p>
            </article>

            <article class="summary-card">
                <h3>Total Games</h3>
                <p class="summary-number">${state.games.length}</p>
            </article>

        </section>

        <section class="content-section">

            <div class="section-heading">
                <h3>Your Tournaments</h3>

                <button data-view="new-tournament">
                    + New Tournament
                </button>
            </div>

            ${
                recentTournaments.length === 0
                ? `<p class="empty-message">
                    You haven't created any tournaments yet.
                   </p>`
                : recentTournaments.map(tournament => {

                    const gameCount = state.games.filter(
                        game => game.tournamentId === tournament.id
                    ).length;

                    const names = tournament.playerIds.map(
                        id => findPlayerByID(id)?.name ?? "Unknown player"
                    );

                    return `
                        <article class="tournament-card">

                            <div>
                                <h4>${escapeHTML(tournament.name)}</h4>
                                <p>${names.map(escapeHTML).join(", ")}</p>
                                <small>
                                    ${gameCount} games played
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

        <section class="content-section">

            <h3>Quick Actions</h3>

            <div class="quick-actions">
                <button data-view="players">Manage Players</button>
                <button data-view="new-tournament">Create Tournament</button>
            </div>

        </section>
    `;
}


// ==================================================
// PLAYER MANAGEMENT
// ==================================================

function renderPlayers() {

    const sortedPlayers = [...state.players].sort(
        (a, b) => a.name.localeCompare(b.name)
    );

    app.innerHTML = `
        <section class="page-heading">
            <h2>Player Management</h2>
            <p>Manage player profiles and wallet balances.</p>
        </section>

        <section class="content-section">

            <h3>Add New Player</h3>

            <form id="add-player-form">

                <div class="form-group">
                    <label for="player-name">Player name</label>
                    <input
                        type="text"
                        id="player-name"
                        name="name"
                        maxlength="40"
                        required>
                </div>

                <div class="form-group">
                    <label for="player-balance">Starting balance (£)</label>
                    <input
                        type="number"
                        id="player-balance"
                        name="balance"
                        min="0"
                        max="1000000"
                        step="0.01"
                        value="10.00"
                        required>
                </div>

                <button type="submit">Add Player</button>

            </form>

        </section>

        <section class="content-section">

            <h3>Add Money to a Wallet</h3>

            ${
                sortedPlayers.length === 0
                ? `<p class="empty-message">Add a player first.</p>`
                : `
                    <form id="top-up-form">

                        <div class="form-group">
                            <label for="top-up-player">Player</label>

                            <select id="top-up-player" name="playerId" required>
                                ${sortedPlayers.map(player => `
                                    <option value="${escapeHTML(player.id)}">
                                        ${escapeHTML(player.name)}
                                    </option>
                                `).join("")}
                            </select>
                        </div>

                        <div class="form-group">
                            <label for="top-up-amount">Amount (£)</label>

                            <input
                                type="number"
                                id="top-up-amount"
                                name="amount"
                                min="0.01"
                                max="1000000"
                                step="0.01"
                                required>
                        </div>

                        <button type="submit">Add Money</button>

                    </form>
                `
            }

        </section>


        <section class="content-section">

            <h3>Withdraw Money from a Wallet</h3>

            ${
                sortedPlayers.length === 0
                ? `<p class="empty-message">Add a player first.</p>`
                : `
                    <form id="withdrawal-form">

                        <div class="form-group">
                            <label for="withdrawal-player">Player</label>

                            <select id="withdrawal-player" name="playerId" required>
                                ${sortedPlayers.map(player => `
                                    <option value="${escapeHTML(player.id)}">
                                        ${escapeHTML(player.name)}
                                    </option>
                                `).join("")}
                            </select>
                        </div>

                        <div class="form-group">
                            <label for="withdrawal-amount">Amount (£)</label>

                            <input
                                type="number"
                                id="withdrawal-amount"
                                name="amount"
                                min="0.01"
                                max="1000000"
                                step="0.01"
                                required>
                        </div>

                        <button type="submit" class="secondary-button">
                            Withdraw Money
                        </button>

                    </form>
                `
            }

        </section>


        <section class="content-section">

            <h3>Registered Players</h3>

            ${
                sortedPlayers.length === 0
                ? `<p class="empty-message">No players registered yet.</p>`
                : sortedPlayers.map(player => {

                    if (state.editingPlayerId === player.id) {

                        return `
                            <form
                                class="player-card edit-player-form"
                                data-id="${escapeHTML(player.id)}">

                                <div class="form-group">
                                    <label>Player name</label>

                                    <input
                                        name="name"
                                        value="${escapeHTML(player.name)}"
                                        maxlength="40"
                                        required>
                                </div>

                                <p>
                                    Wallet:
                                    <strong>${formatMoney(player.balance)}</strong>
                                </p>

                                <div class="button-group">
                                    <button type="submit">Save Name</button>

                                    <button
                                        type="button"
                                        class="secondary-button"
                                        data-action="cancel-edit">
                                        Cancel
                                    </button>
                                </div>

                            </form>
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

                            <button
                                class="secondary-button"
                                data-action="edit-player"
                                data-id="${escapeHTML(player.id)}">
                                Edit
                            </button>

                        </article>
                    `;
                }).join("")
            }

        </section>
    `;
}

// ==================================================
// TRANSACTION HISTORY
// ==================================================


function getTransactionTypeLabel(type) {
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


async function renderTransactions() {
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

    // Read the current filter selections.
    const playerFilter = state.transactionPlayerFilter ?? "all";
    const typeFilter = state.transactionTypeFilter ?? "all";
    const tournamentFilter = state.transactionTournamentFilter ?? "all";
    const gameFilter = state.transactionGameFilter ?? "all";
    const dateFromFilter = state.transactionDateFromFilter ?? "";
    const dateToFilter = state.transactionDateToFilter ?? "";

    // Convert a timestamp into a local YYYY-MM-DD date.
    const getLocalDate = timestamp => {
        const date = new Date(timestamp);

        if (Number.isNaN(date.getTime())) return "";

        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    };

    // Apply all filters together.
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

    // Look up player names.
    const playerName = id => {
        if (!id) return "Game pot";

        const player = findPlayerByID(id);
        return player ? player.name : `Unknown player (${id})`;
    };

    // Describe where the money came from and went.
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

    const getTournamentName = id => {
        const tournament = findTournamentByID(id);
        return tournament ? tournament.name : "Unknown tournament";
    };

    // Only show games belonging to the selected tournament.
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
                            ? `${tournament?.name ?? "Unknown tournament"} – Game ${game.gameNumber}`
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

//------------

async function addPlayer(form) {

    const formData = new FormData(form);

    const name = formData.get("name").trim();
    const balance = Number(formData.get("balance"));

    if (!name || !Number.isFinite(balance) || balance < 0) {
        alert("Please enter a valid name and starting balance.");
        return;
    }

    const balancePence = Math.round(balance * 100);

    const player = {
        id: generateID(),
        name,
        balance: balancePence,
        initialBalance: balancePence,
        createdAt: new Date().toISOString()
    };

    const transaction = {
        id: generateID(),
        type: "initial-wallet-funding",
        playerId: player.id,
        amount: balancePence,
        createdAt: new Date().toISOString()
    };

    await commitWalletUpdate(player, transaction);

    state.players.push(player);

    render();
}


async function editPlayer(form) {

    const player = findPlayerByID(form.dataset.id);

    if (!player) {
        alert("Player not found!");
        return;
    }

    const name = new FormData(form).get("name").trim();

    if (!name) {
        alert("Please enter a valid name.");
        return;
    }

    player.name = name;

    await saveRecord("players", player);

    state.editingPlayerId = null;

    render();
}


async function topUpPlayer(form) {

    const formData = new FormData(form);

    const player = findPlayerByID(formData.get("playerId"));
    const amount = Number(formData.get("amount"));

    if (!player || !Number.isFinite(amount) || amount <= 0) {
        alert("Please enter a valid player and amount.");
        return;
    }

    const amountPence = Math.round(amount * 100);

    const updatedPlayer = {
        ...player,
        balance: player.balance + amountPence
    };

    const transaction = {
        id: generateID(),
        type: "wallet-top-up",
        playerId: player.id,
        amount: amountPence,
        createdAt: new Date().toISOString()
    };

    await commitWalletUpdate(updatedPlayer, transaction);

    state.players = state.players.map(p =>
        p.id === player.id ? updatedPlayer : p
    );

    render();

    alert(`${player.name}'s wallet has been topped up.`);
}


async function withdrawFromPlayer(form) {

    const formData = new FormData(form);

    const player = findPlayerByID(formData.get("playerId"));
    const amount = Number(formData.get("amount"));

    if (!player || !Number.isFinite(amount) || amount <= 0) {
        alert("Please enter a valid player and amount.");
        return;
    }

    const amountPence = Math.round(amount * 100);

    if (amountPence <= 0) {
        alert("Please enter an amount of at least 1p.");
        return;
    }

    if (amountPence > player.balance) {
        alert(
            `${player.name} does not have enough money to withdraw that amount.\n\n` +
            `Requested: ${formatMoney(amountPence)}\n` +
            `Available: ${formatMoney(player.balance)}`
        );
        return;
    }

    const updatedPlayer = {
        ...player,
        balance: player.balance - amountPence
    };

    const transaction = {
        id: generateID(),
        type: "wallet-withdrawal",
        playerId: player.id,
        amount: amountPence,
        createdAt: new Date().toISOString()
    };

    await commitWalletUpdate(updatedPlayer, transaction);

    state.players = state.players.map(p =>
        p.id === player.id ? updatedPlayer : p
    );

    render();

    alert(
        `${formatMoney(amountPence)} withdrawn from ${player.name}'s wallet.`
    );
}


async function reverseAndDeleteGames(gameIds, tournamentId = null) {

    // Retrieve all transactions.
    const allTransactions = await getAll("transactions");

    // Only select transactions belonging to the games being deleted.
    const gameTransactions = allTransactions.filter(
        transaction => gameIds.includes(transaction.gameId)
    );

    // Make copies of all player records.
    const updatedPlayers = state.players.map(player => ({
        ...player
    }));

    const playerMap = new Map(
        updatedPlayers.map(player => [player.id, player])
    );

    // Reverse every financial transaction.
    for (const transaction of gameTransactions) {

        const amount = Number(transaction.amount);

        if (!Number.isInteger(amount) || amount < 0) {
            alert("A game contains an invalid financial transaction. Deletion cancelled.");
            return false;
        }

        // Money originally paid out by a player returns to them.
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

        // Money originally received by a player is taken back.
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

    // Check that no wallet would become negative.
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

    // Identify the transactions to delete.
    const deleteTransactionIds = gameTransactions.map(
        transaction => transaction.id
    );

    // Save all wallet changes and deletions atomically.
    await commitDeletion({
        players: updatedPlayers,
        gameIds,
        deleteTransactionIds,
        tournamentId
    });

    // Update application state after successful database save.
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


async function deleteGame(gameId) {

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

    render();

    alert("Game deleted and all associated transactions reversed.");
}


async function deleteTournament(tournamentId) {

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

    render();

    alert("Tournament deleted and all associated game transactions reversed.");
}


// ==================================================
// TOURNAMENT MANAGEMENT
// ==================================================

function renderNewTournament() {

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


async function createTournament(form) {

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

    render();
}


function renderTournament() {

    const tournament = findTournamentByID(state.activeTournamentId);

    if (!tournament) {
        state.view = "home";
        render();
        return;
    }

    const tournamentPlayers = tournament.playerIds.map(
        id => findPlayerByID(id)
    );

    const tournamentGames = state.games
        .filter(game => game.tournamentId === tournament.id)
        .sort((a, b) => a.gameNumber - b.gameNumber);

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
                    data-action="start-game"
                    data-id="${escapeHTML(tournament.id)}">
                    + Start New Game
                </button>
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


// ==================================================
// GAME CREATION
// ==================================================

async function startGame(tournamentId) {

    const tournament = findTournamentByID(tournamentId);

    if (!tournament) {
        alert("Tournament not found!");
        return;
    }

    const players = tournament.playerIds.map(findPlayerByID);

    if (players.some(player => !player)) {
        alert("One or more player profiles are missing.");
        return;
    }

    // Each player pays 50p to enter the pot
    const entryCost = 50;

    const insufficientPlayer = players.find(
        player => player.balance < entryCost
    );

    if (insufficientPlayer) {
        alert(
            `${insufficientPlayer.name} needs at least 50p to start. ` +
            `Please top up their wallet first.`
        );

        return;
    }

    const updatedPlayers = players.map(player => ({
        ...player,
        balance: player.balance - entryCost
    }));

    const gameNumber = state.games.filter(
        game => game.tournamentId === tournamentId
    ).length + 1;

    const game = {
        id: generateID(),
        tournamentId,
        gameNumber,
        playerIds: [...tournament.playerIds],
        rounds: [],
        potBalance: players.length * entryCost,
        status: "in-progress",
        winnerId: null,
        startedAt: new Date().toISOString(),
        completedAt: null
    };

    const transactions = updatedPlayers.map(player => ({
        id: generateID(),
        type: "game-entry-contribution",
        gameId: game.id,
        tournamentId,
        fromPlayerId: player.id,
        toPlayerId: null,
        amount: entryCost,
        createdAt: new Date().toISOString()
    }));

    await commitGameUpdate({
        players: updatedPlayers,
        game,
        transactions
    });

    state.players = state.players.map(player =>
        updatedPlayers.find(updated => updated.id === player.id) ?? player
    );

    state.games.push(game);

    state.activeGameId = game.id;
    state.activeTournamentId = tournamentId;
    state.view = "game";

    render();
}


// ==================================================
// GAME SCREEN
// ==================================================


function renderGame() {

    const game = findGameByID(state.activeGameId);

    if (!game) {
        state.view = "home";
        render();
        return;
    }

    const tournament = findTournamentByID(game.tournamentId);

    const players = game.playerIds.map(findPlayerByID);

    const currentRound = game.rounds.length + 1;

    // Calculate cumulative scores
    const totals = {};

    for (const playerId of game.playerIds) {
        totals[playerId] = 0;
    }

    for (const round of game.rounds) {
        for (const playerId of game.playerIds) {
            totals[playerId] += round.scores[playerId] ?? 0;
        }
    }

    const scoreboard = players.map(player => ({
        player,
        total: totals[player.id]
    })).sort((a, b) => a.total - b.total);

    // Format money with a + or - sign
    const formatSignedMoney = amount => {
        const sign = amount > 0 ? "+" : amount < 0 ? "- " : "";
        return sign + formatMoney(Math.abs(amount));
    };

    app.innerHTML = `
        <section class="page-heading">

            <button
                class="back-button"
                data-action="back-to-tournament"
                data-id="${escapeHTML(game.tournamentId)}">
                ← Back to ${escapeHTML(tournament?.name ?? "Tournament")}
            </button>

            <h2>Game ${game.gameNumber}</h2>

            <p>
                ${escapeHTML(tournament?.name ?? "Tournament")}
            </p>

        </section>

        <section class="game-pot">

            <p>Current Pot</p>
            <h2>${formatMoney(game.potBalance)}</h2>

            <small>
                ${game.rounds.length} of 7 rounds completed
            </small>

        </section>

        <section class="content-section">

            <h3>Current Scoreboard</h3>

            <div class="table-wrapper">
                <table class="score-table">

                    <thead>
                        <tr>
                            <th>Player</th>
                            <th>Points</th>
                            <th>Wallet</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${scoreboard.map(entry => `
                            <tr>
                                <td>${escapeHTML(entry.player.name)}</td>
                                <td>${entry.total}</td>
                                <td>${formatMoney(entry.player.balance)}</td>
                            </tr>
                        `).join("")}
                    </tbody>

                </table>
            </div>

        </section>

        <section class="content-section">

            <h3>Round History</h3>

            ${
                game.rounds.length === 0
                ? `<p class="empty-message">No rounds played yet.</p>`
                : game.rounds.map(round => {

                    const winner = findPlayerByID(round.winnerId);

                    // Calculate direct payments for this round
                    const paymentPerLoser = round.allDown ? 100 : 50;

                    return `
                        <article class="round-card round-history-card">

                            <h4>
                                Round ${round.roundNumber}:
                                <span class="round-title round-title-${round.roundNumber}">
                                    ${getRoundTitle(round.roundNumber)}
                                </span>
                            </h4>

                            <p>
                                Winner:
                                ${escapeHTML(winner?.name ?? "Unknown")}
                            </p>

                            <small>
                                ${round.allDown ? "All-down" : "Normal win"}
                            </small>

                            <div class="table-wrapper">

                                <table class="score-table">

                                    <thead>
                                        <tr>
                                            <th>Player</th>
                                            <th>Score</th>
                                            <th>Pot contribution</th>
                                            <th>Winner payment</th>
                                            <th>Total money change</th>
                                        </tr>
                                    </thead>

                                    <tbody>

                                        ${players.map(player => {

                                            const isWinner = player.id === round.winnerId;

                                            const score = round.scores[player.id] ?? 0;

                                            const paymentPerLoser = round.allDown ? 100 : 50;

                                            // Calculate pot contribution
                                            const potContribution =
                                                !isWinner && round.roundNumber <= 6
                                                ? getPotContribution(score)
                                                : 0;

                                            // Calculate direct winner payment
                                            const winnerPayment = isWinner
                                                ? paymentPerLoser * (players.length - 1)
                                                : -paymentPerLoser;

                                            // Calculate total money leaving each player's wallet
                                            const totalMoneyChange = isWinner
                                                ? paymentPerLoser * (players.length - 1)
                                                : -(potContribution + paymentPerLoser);

                                            return `
                                                <tr>
                                                    <td>
                                                        ${escapeHTML(player.name)}
                                                        ${isWinner ? "(Winner)" : ""}
                                                    </td>

                                                    <td>${score}</td>

                                                    <td>
                                                        ${formatSignedMoney(-potContribution)}
                                                    </td>

                                                    <td>
                                                        ${formatSignedMoney(winnerPayment)}
                                                    </td>

                                                    <td>
                                                        ${formatSignedMoney(totalMoneyChange)}
                                                    </td>
                                                </tr>
                                            `;

                                        }).join("")}

                                    </tbody>

                                </table>

                            </div>

                            <div class="round-actions">

                                <button
                                    type="button"
                                    class="secondary-button"
                                    data-action="edit-round"
                                    data-round-number="${round.roundNumber}">
                                    Edit Round
                                </button>

                            </div>

                            ${
                                state.editingRoundNumber === round.roundNumber
                                ? renderRoundEditForm(game, players, round)
                                : ""
                            }

                        </article>
                    `;
                }).join("")
            }

        </section>

        
        ${
            game.status === "in-progress" && currentRound <= 7
            ? renderRoundForm(game, players, currentRound)
            : `
                <section class="content-section completed-message">

                    <h3>Game completed!</h3>

                    ${
                        game.tiedPlayerIds?.length > 1
                        ? `
                            <p>
                                <strong>Shared winners:</strong>
                                ${game.tiedPlayerIds.map(id =>
                                    escapeHTML(findPlayerByID(id)?.name ?? "Unknown")
                                ).join(", ")}
                            </p>
                            <p>The pot has been split between the winners.</p>
                        `
                        : `
                            <p>
                                <strong>Winner:</strong>
                                ${escapeHTML(findPlayerByID(game.winnerId)?.name ?? "Unknown")}
                            </p>
                            <p>The pot has been awarded to the winner.</p>
                        `
                    }

                </section>
            `
        }

    `;
}



// ==================================================
// ROUND ENTRY FORM
// ==================================================

function renderRoundForm(game, players, roundNumber) {

    return `
        <section class="content-section round-entry">

            <h3>
                Enter Round ${roundNumber}:
                <span class="round-title round-title-${roundNumber}">
                    ${getRoundTitle(roundNumber)}
                </span>
            </h3>

            ${
                roundNumber === 7
                ? `<p class="form-hint">
                    Final round: no pot contributions are collected,
                    but winner payments still apply.
                   </p>`
                : `<p class="form-hint">
                    Enter each player's points for this round.
                   </p>`
            }

            <form
                id="round-form"
                data-game-id="${escapeHTML(game.id)}">

                <div class="form-group">

                    <label for="round-winner">Round winner</label>

                    <select
                        id="round-winner"
                        name="winnerId"
                        required>

                        <option value="">Select winner</option>

                        ${players.map(player => `
                            <option value="${escapeHTML(player.id)}">
                                ${escapeHTML(player.name)}
                            </option>
                        `).join("")}

                    </select>

                </div>

                <div class="score-input-grid">

                    ${players.map(player => `
                        <div class="form-group">

                            <label for="score-${escapeHTML(player.id)}">
                                ${escapeHTML(player.name)}'s points
                            </label>

                           <input
                                type="number"
                                id="score-${escapeHTML(player.id)}"
                                name="score_${escapeHTML(player.id)}"
                                min="2"
                                max="200"
                                step="1"
                                class="score-input"
                                required>

                        </div>
                    `).join("")}

                </div>

                <label class="checkbox-option">
                    <input
                        type="checkbox"
                        name="allDown"
                        value="true">

                    <span>Winner went all-down</span>
                </label>

                <button type="submit">
                    Save Round ${roundNumber}
                </button>

            </form>

        </section>
    `;
}


function renderRoundEditForm(game, players, round) {

    return `
        <section class="content-section round-entry">

            <h3>
                Editing Round ${round.roundNumber}:
                <span class="round-title round-title-${round.roundNumber}">
                    ${getRoundTitle(round.roundNumber)}
                </span>
            </h3>

            <p class="form-hint">
                Change the scores, winner or all-down result,
                then save to recalculate the game.
            </p>

            <form
                id="edit-round-form"
                data-game-id="${escapeHTML(game.id)}"
                data-round-number="${round.roundNumber}">

                <div class="form-group">

                    <label for="round-winner">Round winner</label>

                    <select
                        id="round-winner"
                        name="winnerId"
                        required>

                        <option value="">Select winner</option>

                        ${players.map(player => `
                            <option
                                value="${escapeHTML(player.id)}"
                                ${player.id === round.winnerId ? "selected" : ""}>
                                ${escapeHTML(player.name)}
                            </option>
                        `).join("")}

                    </select>

                </div>

                <div class="score-input-grid">

                    ${players.map(player => `
                        <div class="form-group">

                            <label for="score-${escapeHTML(player.id)}">
                                ${escapeHTML(player.name)}'s points
                            </label>

                        <input
                            type="number"
                            id="score-${escapeHTML(player.id)}"
                            name="score_${escapeHTML(player.id)}"
                            min="${player.id === round.winnerId ? 0 : 2}"
                            max="${player.id === round.winnerId ? 0 : 200}"
                            step="1"
                            class="score-input"
                            value="${round.scores[player.id] ?? 0}"
                            ${player.id === round.winnerId ? "readonly" : ""}
                            required>

                        </div>
                    `).join("")}

                </div>

                <label class="checkbox-option">
                    <input
                        type="checkbox"
                        name="allDown"
                        value="true"
                        ${round.allDown ? "checked" : ""}>

                    <span>Winner went all-down</span>
                </label>

                <button type="submit">
                    Save Changes
                </button>

                <button
                    type="button"
                    class="secondary-button"
                    data-action="cancel-edit-round">
                    Cancel
                </button>

            </form>

        </section>
    `;
}



// ==================================================
// SAVE ROUND AND CALCULATE FINANCES
// ==================================================


async function submitRound(form) {

    const game = findGameByID(form.dataset.gameId);

    if (!game || game.status !== "in-progress") {
        alert("This game is not currently accepting rounds.");
        return;
    }

    const roundNumber = game.rounds.length + 1;

    if (roundNumber > 7) {
        alert("This game already has seven rounds.");
        return;
    }

    const formData = new FormData(form);
    const winnerId = formData.get("winnerId");
    const allDown = formData.has("allDown");

    if (!game.playerIds.includes(winnerId)) {
        alert("Please select a valid round winner.");
        return;
    }

    // Collect and validate scores.
    const scores = {};

    for (const playerId of game.playerIds) {

        const rawScore = formData.get(`score_${playerId}`);
        const score = Number(rawScore);

        if (
            rawScore === null ||
            rawScore.trim() === "" ||
            !Number.isInteger(score)
        ) {
            alert("Please enter a valid whole-number score for every player.");
            return;
        }

        if (playerId === winnerId) {
            if (score !== 0) {
                alert("The round winner must have a score of zero.");
                return;
            }
        } else {
            if (score < 2 || score > 200) {
                alert("Every non-winning player must score between 2 and 200.");
                return;
            }
        }

        scores[playerId] = score;
    }

    // Create copies of player records.
    const updatedPlayers = game.playerIds.map(id => ({
        ...findPlayerByID(id)
    }));

    const playerMap = new Map(
        updatedPlayers.map(player => [player.id, player])
    );

    const winner = playerMap.get(winnerId);
    const paymentPerPlayer = allDown ? 100 : 50;

    let totalPotContribution = 0;
    let totalWinnerPayments = 0;

    const transactions = [];

    // Calculate payments from every non-winner.
    for (const playerId of game.playerIds) {

        if (playerId === winnerId) continue;

        const player = playerMap.get(playerId);

        const contribution = roundNumber === 7
            ? 0
            : getPotContribution(scores[playerId]);

        const totalPayment = contribution + paymentPerPlayer;

        if (player.balance < totalPayment) {
            alert(
                `${player.name} has insufficient funds. ` +
                `They need ${formatMoney(totalPayment)}, ` +
                `but only have ${formatMoney(player.balance)}. ` +
                `Please top up their wallet before saving this round.`
            );
            return;
        }

        player.balance -= totalPayment;

        totalPotContribution += contribution;
        totalWinnerPayments += paymentPerPlayer;

        // Record pot contribution.
        if (contribution > 0) {
            transactions.push({
                id: generateID(),
                type: "round-pot-contribution",
                gameId: game.id,
                tournamentId: game.tournamentId,
                roundNumber,
                fromPlayerId: playerId,
                toPlayerId: null,
                amount: contribution,
                createdAt: new Date().toISOString()
            });
        }

        // Record direct payment to winner.
        transactions.push({
            id: generateID(),
            type: "round-winner-payment",
            gameId: game.id,
            tournamentId: game.tournamentId,
            roundNumber,
            fromPlayerId: playerId,
            toPlayerId: winnerId,
            amount: paymentPerPlayer,
            createdAt: new Date().toISOString()
        });
    }

    // Winner receives direct payments.
    winner.balance += totalWinnerPayments;

    // Create round record.
    const round = {
        roundNumber,
        scores,
        winnerId,
        allDown,
        potContribution: totalPotContribution,
        directPayments: totalWinnerPayments,
        createdAt: new Date().toISOString()
    };

    // Create updated game, including the newly submitted round.
    const updatedGame = {
        ...game,
        rounds: [...game.rounds, round],
        potBalance: game.potBalance + totalPotContribution
    };

    // Complete the game after round seven.
    if (roundNumber === 7) {

        const totals = {};

        // IMPORTANT: Include all seven rounds.
        game.playerIds.forEach(playerId => {
            totals[playerId] = updatedGame.rounds.reduce(
                (total, round) => total + (round.scores[playerId] ?? 0),
                0
            );
        });

        const lowestScore = Math.min(...Object.values(totals));

        const tiedPlayerIds = game.playerIds.filter(
            playerId => totals[playerId] === lowestScore
        );

        const payoutTime = new Date().toISOString();
        const potAmount = updatedGame.potBalance;

        if (tiedPlayerIds.length === 1) {

            // One winner receives the entire pot.
            const gameWinnerId = tiedPlayerIds[0];
            const gameWinner = playerMap.get(gameWinnerId);

            gameWinner.balance += potAmount;

            if (potAmount > 0) {
                transactions.push({
                    id: generateID(),
                    type: "game-pot-payout",
                    gameId: game.id,
                    tournamentId: game.tournamentId,
                    fromPlayerId: null,
                    toPlayerId: gameWinnerId,
                    amount: potAmount,
                    createdAt: payoutTime
                });
            }

            updatedGame.winnerId = gameWinnerId;
            updatedGame.tiedPlayerIds = [];

        } else {

            // Split the pot between tied players.
            const share = Math.floor(
                potAmount / tiedPlayerIds.length
            );

            const remainder = potAmount % tiedPlayerIds.length;

            tiedPlayerIds.forEach((playerId, index) => {

                const amount = share + (index < remainder ? 1 : 0);

                const player = playerMap.get(playerId);
                player.balance += amount;

                if (amount > 0) {
                    transactions.push({
                        id: generateID(),
                        type: "game-pot-payout",
                        gameId: game.id,
                        tournamentId: game.tournamentId,
                        fromPlayerId: null,
                        toPlayerId: playerId,
                        amount,
                        createdAt: payoutTime
                    });
                }
            });

            updatedGame.winnerId = null;
            updatedGame.tiedPlayerIds = [...tiedPlayerIds];
        }

        updatedGame.potBalance = 0;
        updatedGame.status = "completed";
        updatedGame.completedAt = payoutTime;
    }

    // Save everything in one database transaction.
    await commitGameUpdate({
        players: updatedPlayers,
        game: updatedGame,
        transactions
    });

    // Update application state after successful database save.
    state.players = state.players.map(player =>
        playerMap.get(player.id) ?? player
    );

    state.games = state.games.map(existing =>
        existing.id === updatedGame.id ? updatedGame : existing
    );

    render();
}



async function editRound(form) {

    const game = findGameByID(form.dataset.gameId);

    if (!game) {
        alert("Game not found.");
        return;
    }

    const roundNumber = Number(form.dataset.roundNumber);

    const roundIndex = game.rounds.findIndex(
        round => round.roundNumber === roundNumber
    );

    if (roundIndex === -1) {
        alert("Round not found.");
        return;
    }

    const formData = new FormData(form);

    const winnerId = formData.get("winnerId");
    const allDown = formData.has("allDown");

    if (!game.playerIds.includes(winnerId)) {
        alert("Please select a valid round winner.");
        return;
    }

    // Collect and validate scores
    const scores = {};

    for (const playerId of game.playerIds) {

        const rawScore = formData.get(`score_${playerId}`);
        const score = Number(rawScore);

        if (
            rawScore === null ||
            rawScore.trim() === "" ||
            !Number.isInteger(score)
        ) {
            alert("Please enter a valid whole-number score for every player.");
            return;
        }

        if (playerId === winnerId) {

            if (score !== 0) {
                alert("The round winner must have a score of zero.");
                return;
            }

        } else {

            if (score < 2 || score > 200) {
                alert(
                    "Every non-winning player must score between 2 and 200."
                );
                return;
            }
        }

        scores[playerId] = score;
    }

    for (const playerId of game.playerIds) {

        const rawScore = formData.get(`score_${playerId}`);
        const score = Number(rawScore);

        if (
            rawScore === null ||
            rawScore.trim() === "" ||
            !Number.isInteger(score) ||
            score < 0
        ) {
            alert("Please enter a valid whole-number score for every player.");
            return;
        }

        scores[playerId] = score;
    }

    if (scores[winnerId] !== 0) {
        alert("The round winner must have a score of zero.");
        return;
    }

    // Get all financial transactions belonging to this game
    const allTransactions = await getAll("transactions");

    const oldGameTransactions = allTransactions.filter(
        transaction => transaction.gameId === game.id
    );

    // Create copies of the current player records
    const updatedPlayers = game.playerIds.map(id => {
        const player = findPlayerByID(id);

        return player ? { ...player } : null;
    });

    if (updatedPlayers.some(player => !player)) {
        alert("One or more player profiles are missing.");
        return;
    }

    const playerMap = new Map(
        updatedPlayers.map(player => [player.id, player])
    );

    // Reverse the existing financial effects of this game
    for (const transaction of oldGameTransactions) {

        const amount = transaction.amount;

        if (transaction.fromPlayerId) {

            const player = playerMap.get(transaction.fromPlayerId);

            if (player) {
                player.balance += amount;
            }
        }

        if (transaction.toPlayerId) {

            const player = playerMap.get(transaction.toPlayerId);

            if (player) {
                player.balance -= amount;
            }
        }
    }

    // Replace the edited round in a copy of the rounds array
    const updatedRounds = game.rounds.map(round =>
        round.roundNumber === roundNumber
            ? {
                ...round,
                scores,
                winnerId,
                allDown,
                createdAt: new Date().toISOString()
            }
            : { ...round }
    );

    const newTransactions = [];

    let potBalance = 0;

    // Recreate the original game entry contributions
    const entryTransactions = oldGameTransactions.filter(
        transaction => transaction.type === "game-entry-contribution"
    );

    for (const playerId of game.playerIds) {

        const player = playerMap.get(playerId);

        const originalEntry = entryTransactions.find(
            transaction => transaction.fromPlayerId === playerId
        );

        const entryCost = originalEntry?.amount ?? 50;

        if (player.balance < entryCost) {
            alert(
                `${player.name} has insufficient funds to recreate ` +
                `their game entry contribution.`
            );
            return;
        }

        player.balance -= entryCost;
        potBalance += entryCost;

        newTransactions.push({
            id: generateID(),
            type: "game-entry-contribution",
            gameId: game.id,
            tournamentId: game.tournamentId,
            fromPlayerId: playerId,
            toPlayerId: null,
            amount: entryCost,
            createdAt: originalEntry?.createdAt ?? game.startedAt
        });
    }

    // Replay all seven rounds using the corrected information
    for (const round of updatedRounds) {

        const winner = playerMap.get(round.winnerId);

        const paymentPerPlayer = round.allDown ? 100 : 50;

        let totalPotContribution = 0;
        let totalWinnerPayments = 0;

        for (const playerId of game.playerIds) {

            if (playerId === round.winnerId) continue;

            const player = playerMap.get(playerId);

            const contribution = round.roundNumber === 7
                ? 0
                : getPotContribution(round.scores[playerId]);

            const totalPayment = contribution + paymentPerPlayer;

            if (player.balance < totalPayment) {

                alert(
                    `${player.name} has insufficient funds for the ` +
                    `revised Round ${round.roundNumber}. ` +
                    `They need ${formatMoney(totalPayment)}, but only ` +
                    `have ${formatMoney(player.balance)}.`
                );

                return;
            }

            player.balance -= totalPayment;

            totalPotContribution += contribution;
            totalWinnerPayments += paymentPerPlayer;

            if (contribution > 0) {

                newTransactions.push({
                    id: generateID(),
                    type: "round-pot-contribution",
                    gameId: game.id,
                    tournamentId: game.tournamentId,
                    roundNumber: round.roundNumber,
                    fromPlayerId: playerId,
                    toPlayerId: null,
                    amount: contribution,
                    createdAt: round.createdAt
                });
            }

            newTransactions.push({
                id: generateID(),
                type: "round-winner-payment",
                gameId: game.id,
                tournamentId: game.tournamentId,
                roundNumber: round.roundNumber,
                fromPlayerId: playerId,
                toPlayerId: round.winnerId,
                amount: paymentPerPlayer,
                createdAt: round.createdAt
            });
        }

        winner.balance += totalWinnerPayments;

        potBalance += totalPotContribution;

        // Update the financial summary stored on the round
        round.potContribution = totalPotContribution;
        round.directPayments = totalWinnerPayments;
    }

    // Recalculate the final game result
    const totals = {};

    for (const playerId of game.playerIds) {
        totals[playerId] = 0;
    }

    for (const round of updatedRounds) {

        for (const playerId of game.playerIds) {
            totals[playerId] += round.scores[playerId] ?? 0;
        }
    }

    let status = "in-progress";
    let gameWinnerId = null;
    let tiedPlayerIds = [];
    let completedAt = null;

    if (updatedRounds.length === 7) {

        const lowestScore = Math.min(...Object.values(totals));

        const gameWinners = game.playerIds.filter(
            id => totals[id] === lowestScore
        );

        if (gameWinners.length === 1) {

            gameWinnerId = gameWinners[0];

            const payout = potBalance;

            playerMap.get(gameWinnerId).balance += payout;

            if (payout > 0) {

                newTransactions.push({
                    id: generateID(),
                    type: "game-pot-payout",
                    gameId: game.id,
                    tournamentId: game.tournamentId,
                    fromPlayerId: null,
                    toPlayerId: gameWinnerId,
                    amount: payout,
                    createdAt: new Date().toISOString()
                });
            }

            potBalance = 0;
            status = "completed";
            completedAt = new Date().toISOString();

        } else {

            status = "awaiting-tiebreak";
            tiedPlayerIds = gameWinners;
        }
    }

    const updatedGame = {
        ...game,
        rounds: updatedRounds,
        potBalance,
        status,
        winnerId: gameWinnerId,
        tiedPlayerIds,
        completedAt
    };

    // Atomically replace the old game transactions
    await commitGameUpdate({
        players: updatedPlayers,
        game: updatedGame,
        transactions: newTransactions,
        deleteTransactionIds: oldGameTransactions.map(
            transaction => transaction.id
        )
    });

    // Update application state after successful save
    state.players = state.players.map(player =>
        playerMap.get(player.id) ?? player
    );

    state.games = state.games.map(existing =>
        existing.id === updatedGame.id ? updatedGame : existing
    );

    state.editingRoundNumber = null;

    render();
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


document.addEventListener("change", event => {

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
        input.min = 2;
        input.max = 200;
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
