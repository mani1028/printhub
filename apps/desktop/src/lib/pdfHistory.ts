import type { DocItem, Job, PrintOptions } from "./types";

export type PdfRevision = {
	doc: DocItem;
	title: string;
	options: PrintOptions;
};
export type PdfUndoPoint = PdfRevision & { resetOnly?: boolean };
export type PrintWorkspace = { docs: DocItem[]; jobs: Job[] };

function localRequest<T>(
	mode: IDBTransactionMode,
	request: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
	return new Promise((resolve, reject) => {
		const open = indexedDB.open("printhub-pdf-edits", 1);
		open.onupgradeneeded = () => {
			open.result.createObjectStore("history");
		};
		open.onerror = () =>
			reject(new Error("Could not open local print storage."));
		open.onsuccess = () => {
			const db = open.result;
			const tx = db.transaction("history", mode);
			let operation: IDBRequest<T>;
			tx.oncomplete = () => {
				db.close();
				resolve(operation.result);
			};
			tx.onabort = () => {
				db.close();
				reject(new Error("Could not save local print data."));
			};
			try {
				operation = request(tx.objectStore("history"));
			} catch {
				tx.abort();
			}
		};
	});
}

// Array keys keep workspace state separate from request IDs.
const documentsKey = ["workspace", 0];
const jobsKey = ["workspace", 1];
export async function readPrintWorkspace(): Promise<
	PrintWorkspace | undefined
> {
	const [docs, jobs] = await localRequest("readonly", (store) =>
		store.getAll(IDBKeyRange.bound(documentsKey, jobsKey)),
	);
	return docs && jobs ? { docs, jobs } : undefined;
}

export async function writePrintWorkspace(
	workspace: PrintWorkspace,
	saveDocuments: boolean,
	history?: { id: string; revisions: PdfUndoPoint[] },
) {
	await localRequest("readwrite", (store) => {
		if (saveDocuments) store.put(workspace.docs, documentsKey);
		if (history) {
			if (history.revisions.length) store.put(history.revisions, history.id);
			else store.delete(history.id);
		}
		return store.put(workspace.jobs, jobsKey);
	});
}

export async function readPdfHistory(id: string): Promise<PdfUndoPoint[]> {
	return (await localRequest("readonly", (store) => store.get(id))) ?? [];
}
