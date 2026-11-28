
const DATABASE_NAME = "KalookiScoreTracker";
const DATABASE_VERSION = 1;

let database;

// Open the database
export function openDatabase() {
    return new Promise((resolve, reject) => {

        const request = indexedDB.open(
            DATABASE_NAME,
            DATABASE_VERSION
        );

        // Create the database structure if necessary
        request.onupgradeneeded = event => {
            const db = event.target.result;

            db.createObjectStore("players", {
                keyPath: "id"
            });

            db.createObjectStore("tournaments", {
                keyPath: "id"
            });
        };

        request.onsuccess = event => {
            database = event.target.result;
            resolve(database);
        };

        request.onerror = () => {
            reject(request.error);
        };
    });
}


// Retrieve all records from a database store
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


// Save or update a record
export function saveRecord(storeName, record) {
    return new Promise((resolve, reject) => {

        const transaction = database.transaction(
            storeName,
            "readwrite"
        );

        const store = transaction.objectStore(storeName);
        store.put(record);

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}
