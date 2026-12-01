const DATABASE_NAME = "KalookiScoreTracker";
const DATABASE_VERSION = 2;

const STORE_NAMES = ["players", "tournaments", "games", "transactions"];

let database;

// Wrap a database transaction while preserving atomic writes and useful errors.
function runTransaction(storeNames, operation, abortMessage = "Database transaction aborted.") {
    return new Promise((resolve, reject) => {
        const transaction = database.transaction(storeNames, "readwrite");

        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error ?? new Error(abortMessage));

        try {
            operation(transaction);
        } catch (error) {
            transaction.abort();
            reject(error);
        }
    });
}

export function openDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

        request.onupgradeneeded = ({ target }) => {
            const db = target.result;

            for (const storeName of STORE_NAMES) {
                if (!db.objectStoreNames.contains(storeName)) {
                    db.createObjectStore(storeName, { keyPath: "id" });
                }
            }
        };

        request.onsuccess = ({ target }) => {
            database = target.result;
            database.onversionchange = () => database.close();
            resolve(database);
        };

        request.onerror = () => reject(request.error);
    });
}

export function getAll(storeName) {
    return new Promise((resolve, reject) => {
        const request = database.transaction(storeName, "readonly")
            .objectStore(storeName)
            .getAll();

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

export function saveRecord(storeName, record) {
    return runTransaction(storeName, transaction => {
        transaction.objectStore(storeName).put(record);
    });
}

// Wallet and transaction records are always committed together.
export function commitWalletUpdate(player, transactionRecord) {
    return runTransaction(["players", "transactions"], transaction => {
        transaction.objectStore("players").put(player);
        transaction.objectStore("transactions").put(transactionRecord);
    });
}

// Game, wallet and transaction changes are committed atomically.
export function commitGameUpdate({
    players,
    game,
    transactions,
    deleteTransactionIds = []
}) {
    return runTransaction(["players", "games", "transactions"], transaction => {
        const playerStore = transaction.objectStore("players");
        const gameStore = transaction.objectStore("games");
        const transactionStore = transaction.objectStore("transactions");

        deleteTransactionIds.forEach(id => transactionStore.delete(id));
        players.forEach(player => playerStore.put(player));
        gameStore.put(game);
        transactions.forEach(record => transactionStore.put(record));
    });
}

// Reverse wallet changes and delete the selected records atomically.
export function commitDeletion({
    players,
    gameIds,
    deleteTransactionIds,
    tournamentId = null
}) {
    return runTransaction(
        ["players", "games", "transactions", "tournaments"],
        transaction => {
            players.forEach(player => transaction.objectStore("players").put(player));
            gameIds.forEach(id => transaction.objectStore("games").delete(id));
            deleteTransactionIds.forEach(id => transaction.objectStore("transactions").delete(id));

            if (tournamentId) {
                transaction.objectStore("tournaments").delete(tournamentId);
            }
        },
        "Deletion transaction aborted."
    );
}

export function commitPlayerDeletion(playerId, transactionIds) {
    return runTransaction(["players", "transactions"], transaction => {
        transaction.objectStore("players").delete(playerId);
        const store = transaction.objectStore("transactions");
        transactionIds.forEach(id => store.delete(id));
    });
}

// Replace every store in one transaction when restoring a backup.
export function replaceAllData({ players, tournaments, games, transactions }) {
    const recordsByStore = { players, tournaments, games, transactions };

    return runTransaction(STORE_NAMES, transaction => {
        for (const storeName of STORE_NAMES) {
            const store = transaction.objectStore(storeName);
            store.clear();
            recordsByStore[storeName].forEach(record => store.put(record));
        }
    }, "Backup restoration was aborted.");
}
