import {
    getAll,
    replaceAllData
} from "./storage.js";

import {
    app
} from "./state.js";

const BACKUP_FORMAT = "kalooki-score-tracker-backup";
const BACKUP_VERSION = 1;
const STORE_NAMES = [
    "players",
    "tournaments",
    "games",
    "transactions"
];

export function renderBackup() {

    app.innerHTML = `
        <section class="page-heading">
            <h2>Data & Backup</h2>
            <p>Keep a safe copy of your players, tournaments, games and financial history.</p>
        </section>

        <section class="content-section">
            <h3>Download a backup</h3>
            <p>
                Export all of your data into a JSON file that you can save
                somewhere safe. You can use this file to restore your data
                later or transfer it to another device.
            </p>
            <button data-action="export-backup">
                Download Backup
            </button>
        </section>

        <section class="content-section">
            <h3>Restore from a backup</h3>
            <p>
                Restore your app using a previously downloaded backup file.
                This will replace all data currently stored on this device.
            </p>
            <input
                type="file"
                id="backup-file-input"
                accept=".json,application/json"
                hidden
            >
            <button data-action="choose-backup">
                Choose Backup File
            </button>
            <p class="backup-warning">
                <strong>Important:</strong> Restoring a backup replaces your
                current players, tournaments, games and transactions.
                Download a fresh backup first if you want to keep the current data.
            </p>
        </section>

        <section class="content-section danger-zone">

            <h3>Reset all data</h3>

            <p>
                Permanently delete all players, tournaments, games,
                scores, wallet balances and transaction history
                stored on this device.
            </p>

            <p>
                <strong>This action cannot be undone.</strong>
                Make sure you have downloaded a backup if you
                want to keep your data.
            </p>

            <button
                class="danger-button"
                data-action="reset-all-data">
                Reset All Data
            </button>

        </section>
    `;
}

function createBackupFilename(date = new Date()) {

    const timestamp = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
    ].join("-");

    return `kalooki-backup-${timestamp}.json`;
}

export async function exportBackup() {

    const data = {};

    for (const storeName of STORE_NAMES) {
        data[storeName] = await getAll(storeName);
    }

    const backup = {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        data
    };

    const file = new Blob(
        [JSON.stringify(backup, null, 2)],
        { type: "application/json" }
    );

    const url = URL.createObjectURL(file);
    const link = document.createElement("a");

    link.href = url;
    link.download = createBackupFilename();

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
}

function validateBackup(backup) {

    if (
        !backup ||
        backup.format !== BACKUP_FORMAT ||
        backup.version !== BACKUP_VERSION ||
        !backup.data ||
        typeof backup.data !== "object"
    ) {
        throw new Error(
            "This file is not a recognised Kalooki Score Tracker backup."
        );
    }

    for (const storeName of STORE_NAMES) {

        const records = backup.data[storeName];

        if (!Array.isArray(records)) {
            throw new Error(
                `The backup is missing valid ${storeName} data.`
            );
        }

        if (records.some(record =>
            !record ||
            typeof record !== "object" ||
            typeof record.id !== "string" ||
            record.id.length === 0
        )) {
            throw new Error(
                `The backup contains an invalid record in ${storeName}.`
            );
        }
    }

    return {
        players: backup.data.players,
        tournaments: backup.data.tournaments,
        games: backup.data.games,
        transactions: backup.data.transactions
    };
}

export async function chooseBackupFile() {

    const fileInput = document.getElementById("backup-file-input");

    if (fileInput) {
        fileInput.click();
    }
}

export async function restoreBackupFile(file) {

    if (!file) return;

    try {

        const contents = await file.text();
        const backup = JSON.parse(contents);
        const data = validateBackup(backup);

        const exportedDate = backup.exportedAt
            ? new Date(backup.exportedAt).toLocaleString("en-GB")
            : "Unknown date";

        const confirmed = confirm(
            "Restore this backup?\n\n" +
            `Backup date: ${exportedDate}\n` +
            `Players: ${data.players.length}\n` +
            `Tournaments: ${data.tournaments.length}\n` +
            `Games: ${data.games.length}\n\n` +
            "This will replace ALL current app data on this device. " +
            "This cannot be undone unless you have another backup."
        );

        if (!confirmed) return;

        await replaceAllData(data);

        alert("Backup restored successfully.");

        // Reload the in-memory data from IndexedDB and refresh the screen.
        window.location.reload();

    } catch (error) {

        console.error("Backup restoration failed:", error);

        alert(
            "The backup could not be restored.\n\n" +
            (error instanceof SyntaxError
                ? "The selected file is not valid JSON."
                : error.message)
        );
    }
}

export async function resetAllData() {

    const confirmed = confirm(
        "Are you sure you want to permanently delete ALL app data?\n\n" +
        "This includes:\n" +
        "• All player profiles and wallet balances\n" +
        "• All tournaments and games\n" +
        "• All round scores and statistics\n" +
        "• All financial transaction history\n\n" +
        "This action cannot be undone. Any data deleted will be lost " +
        "unless you have previously downloaded a backup.\n\n" +
        "Do you want to continue?"
    );

    if (!confirmed) return;

    try {

        await replaceAllData({
            players: [],
            tournaments: [],
            games: [],
            transactions: []
        });

        alert("All app data has been successfully deleted.");

        window.location.reload();

    } catch (error) {

        console.error("Data reset failed:", error);

        alert(
            "The app data could not be reset.\n\n" +
            "Please check the browser console for details."
        );
    }
}