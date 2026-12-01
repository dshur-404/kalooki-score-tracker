
const DATABASE_NAME = "KalookiScoreTracker";
const DATABASE_VERSION = 2;

let database;


// Open database
export function openDatabase() {

    return new Promise((resolve, reject) => {

        const request = indexedDB.open(
            DATABASE_NAME,
            DATABASE_VERSION
        );

        request.onupgradeneeded = event => {

            const db = event.target.result;

            if (!db.objectStoreNames.contains("players")) {
                db.createObjectStore("players", {
                    keyPath: "id"
                });
            }

            if (!db.objectStoreNames.contains("tournaments")) {
                db.createObjectStore("tournaments", {
                    keyPath: "id"
                });
            }

            if (!db.objectStoreNames.contains("games")) {
                db.createObjectStore("games", {
                    keyPath: "id"
                });
            }

            if (!db.objectStoreNames.contains("transactions")) {
                db.createObjectStore("transactions", {
                    keyPath: "id"
                });
            }
        };

        request.onsuccess = event => {
            database = event.target.result;
            resolve(database);
        };

        request.onerror = () => reject(request.error);
    });
}


// Retrieve all records from a store
export function getAll(storeName) {

    return new Promise((resolve, reject) => {

        const transaction = database.transaction(
            storeName,
            "readonly"
        );

        const store = transaction.objectStore(storeName);
        const request = store.getAll();

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}


// Save one record
export function saveRecord(storeName, record) {

    return new Promise((resolve, reject) => {

        const transaction = database.transaction(
            storeName,
            "readwrite"
        );

        transaction.objectStore(storeName).put(record);

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}


// Save wallet changes and their transaction record atomically
export function commitWalletUpdate(player, transactionRecord) {

    return new Promise((resolve, reject) => {

        const transaction = database.transaction(
            ["players", "transactions"],
            "readwrite"
        );

        transaction.objectStore("players").put(player);
        transaction.objectStore("transactions").put(transactionRecord);

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}


// Save a game, player balances and transactions atomically

export function commitGameUpdate({
    players,
    game,
    transactions,
    deleteTransactionIds = []
}) {

    return new Promise((resolve, reject) => {

        const transaction = database.transaction(
            ["players", "games", "transactions"],
            "readwrite"
        );

        const playerStore = transaction.objectStore("players");
        const gameStore = transaction.objectStore("games");
        const transactionStore = transaction.objectStore("transactions");

        // Remove old transactions that are being replaced
        deleteTransactionIds.forEach(id => {
            transactionStore.delete(id);
        });

        // Save updated player wallets
        players.forEach(player => {
            playerStore.put(player);
        });

        // Save updated game
        gameStore.put(game);

        // Save replacement transactions
        transactions.forEach(record => {
            transactionStore.put(record);
        });

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}


// Delete games and optionally their parent tournament,
// while saving reversed wallet balances atomically.
export function commitDeletion({
    players,
    gameIds,
    deleteTransactionIds,
    tournamentId = null
}) {

    return new Promise((resolve, reject) => {

        const transaction = database.transaction(
            ["players", "games", "transactions", "tournaments"],
            "readwrite"
        );

        const playerStore = transaction.objectStore("players");
        const gameStore = transaction.objectStore("games");
        const transactionStore = transaction.objectStore("transactions");
        const tournamentStore = transaction.objectStore("tournaments");

        // Save reversed wallet balances.
        players.forEach(player => {
            playerStore.put(player);
        });

        // Delete all selected games.
        gameIds.forEach(id => {
            gameStore.delete(id);
        });

        // Delete their associated financial transactions.
        deleteTransactionIds.forEach(id => {
            transactionStore.delete(id);
        });

        // Delete the tournament too, if requested.
        if (tournamentId) {
            tournamentStore.delete(tournamentId);
        }

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(
            transaction.error ?? new Error("Deletion transaction aborted.")
        );
    });
}

export function commitPlayerDeletion(playerId, transactionIds) {

    return new Promise((resolve, reject) => {

        const transaction = database.transaction(
            ["players", "transactions"],
            "readwrite"
        );

        transaction.objectStore("players").delete(playerId);

        const transactionStore = transaction.objectStore("transactions");

        transactionIds.forEach(id => {
            transactionStore.delete(id);
        });

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}
