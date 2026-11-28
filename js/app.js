
import {
    openDatabase,
    getAll,
    saveRecord
} from "./storage.js";


// --------------------------------------------------
// APPLICATION STATE
// --------------------------------------------------

const state = {
    players: [],
    tournaments: [],
    view: "home",
    activeTournamentId: null,
    editingPlayerId: null
};

const app = document.getElementById("app");


// --------------------------------------------------
// GENERAL HELPER FUNCTIONS
// --------------------------------------------------

// Generate a unique ID
function generateID() {
    return crypto.randomUUID();
}


// Format integer pence as pounds
function formatMoney(pence) {
    return new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: "GBP"
    }).format(pence / 100);
}


// Safely display user-entered text in HTML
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


// Find a player using their ID
function findPlayerByID(id) {
    return state.players.find(player => player.id === id);
}


// Find a tournament using its ID
function findTournamentByID(id) {
    return state.tournaments.find(
        tournament => tournament.id === id
    );
}


// --------------------------------------------------
// DATA LOADING
// --------------------------------------------------

async function refreshData() {
    state.players = await getAll("players");
    state.tournaments = await getAll("tournaments");

    render();
}


// --------------------------------------------------
// NAVIGATION AND DISPLAY
// --------------------------------------------------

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

        default:
            renderHome();
    }
}


// --------------------------------------------------
// HOME SCREEN
// --------------------------------------------------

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
                <p class="summary-number">
                    ${state.players.length}
                </p>
            </article>

            <article class="summary-card">
                <h3>Saved Tournaments</h3>
                <p class="summary-number">
                    ${state.tournaments.length}
                </p>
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
                    Create one to get started!
                   </p>`
                : recentTournaments.map(tournament => {

                    const names = tournament.playerIds
                        .map(id => findPlayerByID(id)?.name ?? "Unknown player");

                    return `
                        <article class="tournament-card">
                            <div>
                                <h4>${escapeHTML(tournament.name)}</h4>
                                <p>${names.map(escapeHTML).join(", ")}</p>
                                <small>
                                    ${tournament.playerIds.length} players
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
            <div class="section-heading">
                <h3>Quick Actions</h3>
            </div>

            <div class="quick-actions">
                <button data-view="players">
                    Manage Players
                </button>

                <button data-view="new-tournament">
                    Create Tournament
                </button>
            </div>
        </section>
    `;
}


// --------------------------------------------------
// PLAYER MANAGEMENT
// --------------------------------------------------

function renderPlayers() {

    const sortedPlayers = [...state.players].sort(
        (a, b) => a.name.localeCompare(b.name)
    );

    app.innerHTML = `
        <section class="page-heading">
            <h2>Player Management</h2>
            <p>Manage your registered players and wallet balances.</p>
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
                        placeholder="e.g. Alice"
                        maxlength="40"
                        required>
                </div>

                <div class="form-group">
                    <label for="player-balance">
                        Starting balance (£)
                    </label>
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

            <h3>Registered Players</h3>

            ${
                sortedPlayers.length === 0
                ? `<p class="empty-message">
                    No players registered yet.
                   </p>`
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


// --------------------------------------------------
// CREATE TOURNAMENT
// --------------------------------------------------

function renderNewTournament() {

    const sortedPlayers = [...state.players].sort(
        (a, b) => a.name.localeCompare(b.name)
    );

    app.innerHTML = `
        <section class="page-heading">
            <h2>Create New Tournament</h2>
            <p>Choose a name and select the players taking part.</p>
        </section>

        <section class="content-section">

            ${
                sortedPlayers.length < 2
                ? `
                    <p class="empty-message">
                        You need at least two registered players
                        before creating a tournament.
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
                                placeholder="e.g. Christmas 2026"
                                maxlength="60"
                                required>
                        </div>

                        <h3>Select Players</h3>

                        <p class="form-hint">
                            Select everyone participating in this tournament.
                        </p>

                        <div class="player-selection">

                            ${sortedPlayers.map(player => `
                                <label class="player-option">
                                    <input
                                        type="checkbox"
                                        name="playerIds"
                                        value="${escapeHTML(player.id)}">

                                    <span>
                                        ${escapeHTML(player.name)}
                                    </span>

                                    <small>
                                        ${formatMoney(player.balance)}
                                    </small>
                                </label>
                            `).join("")}

                        </div>

                        <button type="submit">
                            Create Tournament
                        </button>

                    </form>
                `
            }

        </section>
    `;
}


// --------------------------------------------------
// OPEN EXISTING TOURNAMENT
// --------------------------------------------------

function renderTournament() {

    const tournament = findTournamentByID(
        state.activeTournamentId
    );

    if (!tournament) {
        state.view = "home";
        renderHome();
        return;
    }

    const tournamentPlayers = tournament.playerIds
        .map(id => findPlayerByID(id));

    app.innerHTML = `
        <section class="page-heading">

            <button
                class="back-button"
                data-view="home">
                ← Back to Overview
            </button>

            <h2>${escapeHTML(tournament.name)}</h2>

            <p>
                Created:
                ${new Date(tournament.createdAt).toLocaleDateString("en-GB")}
            </p>

        </section>

        <section class="content-section">

            <h3>Participating Players</h3>

            <div class="player-grid">

                ${tournamentPlayers.map(player => {

                    if (!player) {
                        return `
                            <article class="player-card">
                                <p>Missing player profile</p>
                            </article>
                        `;
                    }

                    return `
                        <article class="player-card">
                            <h4>${escapeHTML(player.name)}</h4>
                            <p class="player-balance">
                                ${formatMoney(player.balance)}
                            </p>
                            <small>Current wallet balance</small>
                        </article>
                    `;
                }).join("")}

            </div>

        </section>

        <section class="content-section">

            <h3>Games</h3>

            <p class="empty-message">
                No games have been added to this tournament yet.
                Game creation and score entry are our next development milestone.
            </p>

        </section>
    `;
}


// --------------------------------------------------
// ADD PLAYER
// --------------------------------------------------

async function addPlayer(form) {

    const formData = new FormData(form);

    const name = formData.get("name").trim();
    const balance = Number(formData.get("balance"));

    if (!name || !Number.isFinite(balance) || balance < 0) {
        alert("Please enter a valid name and starting balance.");
        return;
    }

    const player = {
        id: generateID(),
        name: name,
        balance: Math.round(balance * 100),
        createdAt: new Date().toISOString()
    };

    await saveRecord("players", player);

    state.players.push(player);

    state.view = "players";
    render();
}


// --------------------------------------------------
// EDIT PLAYER
// --------------------------------------------------

async function editPlayer(form) {

    const player = findPlayerByID(form.dataset.id);

    if (!player) {
        alert("Player not found!");
        return;
    }

    const formData = new FormData(form);
    const name = formData.get("name").trim();

    if (!name) {
        alert("Please enter a valid name.");
        return;
    }

    player.name = name;

    await saveRecord("players", player);

    state.editingPlayerId = null;
    render();
}


// --------------------------------------------------
// CREATE TOURNAMENT
// --------------------------------------------------

async function createTournament(form) {

    const formData = new FormData(form);

    const name = formData.get("name").trim();

    const playerIds = formData.getAll("playerIds");

    if (!name) {
        alert("Please enter a tournament name.");
        return;
    }

    if (playerIds.length < 2) {
        alert("Please select at least two players.");
        return;
    }

    const tournament = {
        id: generateID(),
        name: name,
        playerIds: playerIds,
        games: [],
        createdAt: new Date().toISOString()
    };

    await saveRecord("tournaments", tournament);

    state.tournaments.push(tournament);

    state.activeTournamentId = tournament.id;
    state.view = "tournament";

    render();
}


// --------------------------------------------------
// EVENT HANDLING
// --------------------------------------------------

// Handle navigation and buttons
document.addEventListener("click", event => {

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

    if (action === "open-tournament") {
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
});


// Handle form submissions
document.addEventListener("submit", async event => {

    event.preventDefault();

    const form = event.target;

    try {

        if (form.id === "add-player-form") {
            await addPlayer(form);
        }

        else if (form.id === "new-tournament-form") {
            await createTournament(form);
        }

        else if (form.classList.contains("edit-player-form")) {
            await editPlayer(form);
        }

    } catch (error) {

        console.error("Application error:", error);

        alert("Something went wrong. Please check the console for details.");
    }
});


// --------------------------------------------------
// START APPLICATION
// --------------------------------------------------

async function startApplication() {

    try {

        await openDatabase();
        await refreshData();

        console.log("Family Card Tracker loaded successfully!");

    } catch (error) {

        console.error("Could not start application:", error);

        app.innerHTML = `
            <p class="error-message">
                Unable to load the application database.
                Please check the browser console.
            </p>
        `;
    }
}

startApplication();
