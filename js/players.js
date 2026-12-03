
import {
    saveRecord,
    commitWalletUpdate,
    commitPlayerDeletion,
    getAll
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
    findPlayerByID
} from "./helpers.js";

function playerNameExists(name, excludedPlayerId = null) {
    const normalisedName = name.trim().toLowerCase();

    return state.players.some(player =>
        player.id !== excludedPlayerId &&
        player.name.trim().toLowerCase() === normalisedName
    );
}

async function saveWalletAdjustment(player, amountPence, type) {
    const updatedPlayer = {
        ...player,
        balance: player.balance + amountPence
    };

    await commitWalletUpdate(updatedPlayer, {
        id: generateID(),
        type,
        playerId: player.id,
        amount: Math.abs(amountPence),
        createdAt: new Date().toISOString()
    });

    state.players = state.players.map(existing =>
        existing.id === player.id ? updatedPlayer : existing
    );

    renderApp();
    return updatedPlayer;
}

export function renderPlayers() {

    const sortedPlayers = [...state.players].sort(
        (a, b) => a.name.localeCompare(b.name)
    );

    app.innerHTML = `
        <section class="page-heading">
            <h2>Player Management</h2>
            <p>Manage players and their wallets.</p>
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
                        value="5.00"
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
                                <option value="" selected disabled>Select player</option>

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
                                <option value="" selected disabled>Select player</option>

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

                        <button type="submit" class="primary-button">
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

                            <div class="button-group">

                                <button
                                    class="secondary-button"
                                    data-action="edit-player"
                                    data-id="${escapeHTML(player.id)}">
                                    Edit
                                </button>

                                ${
                                    !state.tournaments.some(tournament =>
                                        tournament.playerIds.includes(player.id)
                                    )
                                    ? `
                                        <button
                                            class="secondary-button"
                                            data-action="delete-player"
                                            data-id="${escapeHTML(player.id)}">
                                            Delete
                                        </button>
                                    `
                                    : ""
                                }

                            </div>

                        </article>
                    `;
                }).join("")
            }

        </section>
    `;
}

export async function addPlayer(form) {

    const formData = new FormData(form);

    const name = formData.get("name").trim();
    const balance = Number(formData.get("balance"));

    if (!name || !Number.isFinite(balance) || balance < 0) {
        alert("Please enter a valid name and starting balance.");
        return;
    }
    if (playerNameExists(name)) {
        alert("A player with this name already exists. Please choose another name.");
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

    renderApp();
}

export async function editPlayer(form) {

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
    if (playerNameExists(name, player.id)) {
        alert("A player with this name already exists. Please choose another name.");
        return;
    }

    player.name = name;

    await saveRecord("players", player);

    state.editingPlayerId = null;

    renderApp();
}

export async function topUpPlayer(form) {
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

    await saveWalletAdjustment(player, amountPence, "wallet-top-up");
    alert(`${player.name}'s wallet has been topped up.`);
}

export async function withdrawFromPlayer(form) {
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

    await saveWalletAdjustment(player, -amountPence, "wallet-withdrawal");
    alert(`${formatMoney(amountPence)} withdrawn from ${player.name}'s wallet.`);
}

export async function deletePlayer(playerId) {

    const player = findPlayerByID(playerId);

    if (!player) return;

    const isParticipating = state.tournaments.some(tournament =>
        tournament.playerIds.includes(playerId)
    );

    if (isParticipating) {
        alert("You cannot delete a player participating in a tournament.");
        return;
    }

    if (!confirm(
        `Delete ${player.name} and their wallet history? This cannot be undone.`
    )) return;

    const transactions = await getAll("transactions");

    const transactionIds = transactions
        .filter(transaction =>
            transaction.playerId === playerId ||
            transaction.fromPlayerId === playerId ||
            transaction.toPlayerId === playerId
        )
        .map(transaction => transaction.id);

    await commitPlayerDeletion(playerId, transactionIds);

    state.players = state.players.filter(p => p.id !== playerId);

    renderApp();
}
