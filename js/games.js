import {
    getAll,
    commitGameUpdate
} from "./storage.js";

import {
    state,
    app,
    renderApp,
    GAME_RULES
} from "./state.js";

import {
    generateID,
    getRoundTitle,
    formatMoney,
    escapeHTML,
    findPlayerByID,
    findTournamentByID,
    findGameByID,
    getPotContribution,
    getValidatedRoundScores
} from "./helpers.js";

function calculateGameTotals(playerIds, rounds) {
    return Object.fromEntries(playerIds.map(playerId => [
        playerId,
        rounds.reduce((total, round) => total + (round.scores[playerId] ?? 0), 0)
    ]));
}

export async function startGame(tournamentId) {

    const tournament = findTournamentByID(tournamentId);

    if (!tournament) {
        alert("Tournament not found!");
        return;
    }
    const tournamentGames = state.games
        .filter(game => game.tournamentId === tournamentId)
        .sort((a, b) => a.gameNumber - b.gameNumber);

    const latestGame = tournamentGames[tournamentGames.length - 1];

    if (latestGame && latestGame.status !== "completed") {
        alert("Please complete the current game before starting another.");
        return;
    }

    const players = tournament.playerIds.map(findPlayerByID);

    if (players.some(player => !player)) {
        alert("One or more player profiles are missing.");
        return;
    }

    // Each player pays 50p to enter the pot
    const entryCost = GAME_RULES.entryFeePence;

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

    renderApp();
}

export function renderGame() {

    const game = findGameByID(state.activeGameId);

    if (!game) {
        state.view = "home";
        renderApp();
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
                ${game.rounds.length} of ${GAME_RULES.roundCount} rounds completed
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
                        ${scoreboard.map((entry, index) => `
                            <tr>
                                <td>
                                    ${escapeHTML(entry.player.name)}
                                    ${
                                        game.status === "completed" &&
                                        (
                                            entry.player.id === game.winnerId ||
                                            game.tiedPlayerIds?.includes(entry.player.id)
                                        )
                                            ? " (Winner)"
                                            : index === 0 && game.status === "in-progress" && game.rounds.length > 0
                                                ? " "
                                                : ""
                                    }
                                </td>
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
                    const paymentPerLoser = round.allDown ? GAME_RULES.allDownWinnerPaymentPence : GAME_RULES.normalWinnerPaymentPence;

                    return `
                        <details
                            class="round-card round-history-card"
                            ${state.editingRoundNumber === round.roundNumber ? "open" : ""}
                        >

                            <summary class="round-summary">

                                <div>
                                    <h4>
                                        Round ${round.roundNumber}:
                                        <span class="round-title round-title-${round.roundNumber}">
                                            ${getRoundTitle(round.roundNumber, game.playerIds.length)}
                                        </span>
                                    </h4>

                                    <p>
                                        Winner: ${escapeHTML(winner?.name ?? "Unknown")}
                                    </p>
                                </div>

                            </summary>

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

                                            const paymentPerLoser = round.allDown ? GAME_RULES.allDownWinnerPaymentPence : GAME_RULES.normalWinnerPaymentPence;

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
                                                        ${escapeHTML(player.name)}${isWinner ? " (Winner) " : ""}
                                                    </td>

                                                    <td>${score}</td>

                                                    <td>
                                                        ${formatSignedMoney(-potContribution)}
                                                    </td>

                                                    <td>
                                                        ${formatSignedMoney(winnerPayment)}
                                                    </td>

                                                    <td>
                                                        <span class="${
                                                            totalMoneyChange > 0
                                                                ? "positive-transaction"
                                                                : totalMoneyChange < 0
                                                                    ? "negative-transaction"
                                                                    : ""
                                                        }">
                                                            ${formatSignedMoney(totalMoneyChange)}
                                                        </span>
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

                        </details>
                    `;
                }).join("")
            }

        </section>

        ${
            game.status === "in-progress" && currentRound <= GAME_RULES.roundCount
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

export function renderRoundForm(game, players, roundNumber) {

    return `
        <section class="content-section round-entry">

            <h3>
                Enter Round ${roundNumber}:
                <span class="round-title round-title-${roundNumber}">
                    ${getRoundTitle(roundNumber, players.length)}
                </span>
            </h3>

            ${
                roundNumber === GAME_RULES.roundCount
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
                                min="0"
                                max="${GAME_RULES.maximumScore}"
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

export function renderRoundEditForm(game, players, round) {

    return `
        <section class="content-section round-entry">

            <h3>
                Editing Round ${round.roundNumber}:
                <span class="round-title round-title-${round.roundNumber}">
                    ${getRoundTitle(round.roundNumber, game.playerIds.length)}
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
                            min="${player.id === round.winnerId ? 0 : GAME_RULES.minimumLosingScore}"
                            max="${player.id === round.winnerId ? 0 : GAME_RULES.maximumScore}"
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

export async function submitRound(form) {

    const game = findGameByID(form.dataset.gameId);

    if (!game || game.status !== "in-progress") {
        alert("This game is not currently accepting rounds.");
        return;
    }

    const roundNumber = game.rounds.length + 1;

    if (roundNumber > GAME_RULES.roundCount) {
        alert(`This game already has ${GAME_RULES.roundCount} rounds.`);
        return;
    }

    const formData = new FormData(form);
    const winnerId = formData.get("winnerId");
    const allDown = formData.has("allDown");

    if (!game.playerIds.includes(winnerId)) {
        alert("Please select a valid round winner.");
        return;
    }

    const { scores, error } = getValidatedRoundScores(
        formData,
        game.playerIds,
        winnerId
    );

    if (error) {
        alert(error);
        return;
    }

    // Create copies of player records.
    const updatedPlayers = game.playerIds.map(id => ({
        ...findPlayerByID(id)
    }));

    const playerMap = new Map(
        updatedPlayers.map(player => [player.id, player])
    );

    const winner = playerMap.get(winnerId);
    const paymentPerPlayer = allDown ? GAME_RULES.allDownWinnerPaymentPence : GAME_RULES.normalWinnerPaymentPence;

    let totalPotContribution = 0;
    let totalWinnerPayments = 0;

    const transactions = [];

    // Calculate payments from every non-winner.
    for (const playerId of game.playerIds) {

        if (playerId === winnerId) continue;

        const player = playerMap.get(playerId);

        const contribution = roundNumber === GAME_RULES.roundCount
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
    if (roundNumber === GAME_RULES.roundCount) {

        const totals = calculateGameTotals(game.playerIds, updatedGame.rounds);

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
                    roundNumber: 7,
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
                        roundNumber: 7,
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

    renderApp();
}

export async function editRound(form) {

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

    const { scores, error } = getValidatedRoundScores(
        formData,
        game.playerIds,
        winnerId
    );

    if (error) {
        alert(error);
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

        const entryCost = originalEntry?.amount ?? GAME_RULES.entryFeePence;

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

        const paymentPerPlayer = round.allDown ? GAME_RULES.allDownWinnerPaymentPence : GAME_RULES.normalWinnerPaymentPence;

        let totalPotContribution = 0;
        let totalWinnerPayments = 0;

        for (const playerId of game.playerIds) {

            if (playerId === round.winnerId) continue;

            const player = playerMap.get(playerId);

            const contribution = round.roundNumber === GAME_RULES.roundCount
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
    const totals = calculateGameTotals(game.playerIds, updatedRounds);

    let status = "in-progress";
    let gameWinnerId = null;
    let tiedPlayerIds = [];
    let completedAt = null;

    if (updatedRounds.length === GAME_RULES.roundCount) {

        const lowestScore = Math.min(...Object.values(totals));

        const gameWinners = game.playerIds.filter(
            id => totals[id] === lowestScore
        );

        if (gameWinners.length === 1) {

            // One winner receives the entire pot.
            gameWinnerId = gameWinners[0];

            const payout = potBalance;
            const payoutTime = new Date().toISOString();

            playerMap.get(gameWinnerId).balance += payout;

            if (payout > 0) {
                newTransactions.push({
                    id: generateID(),
                    type: "game-pot-payout",
                    gameId: game.id,
                    tournamentId: game.tournamentId,
                    roundNumber: 7;
                    fromPlayerId: null,
                    toPlayerId: gameWinnerId,
                    amount: payout,
                    createdAt: payoutTime
                });
            }

            potBalance = 0;
            status = "completed";
            completedAt = payoutTime;

        } else {

            // Split the pot between tied players.
            const payoutTime = new Date().toISOString();

            const share = Math.floor(
                potBalance / gameWinners.length
            );

            const remainder = potBalance % gameWinners.length;

            gameWinners.forEach((playerId, index) => {

                // Any remainder pennies go to earlier players
                // in the tournament's player order.
                const amount = share + (index < remainder ? 1 : 0);

                playerMap.get(playerId).balance += amount;

                if (amount > 0) {
                    newTransactions.push({
                        id: generateID(),
                        type: "game-pot-payout",
                        gameId: game.id,
                        tournamentId: game.tournamentId,
                        roundNumber: 7,
                        fromPlayerId: null,
                        toPlayerId: playerId,
                        amount,
                        createdAt: payoutTime
                    });
                }
            });

            gameWinnerId = null;
            tiedPlayerIds = [...gameWinners];

            potBalance = 0;
            status = "completed";
            completedAt = payoutTime;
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

    renderApp();
}
