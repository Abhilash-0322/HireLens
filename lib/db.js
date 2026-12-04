import { connectDatabase } from '../server/database.js';

const globalForDb = globalThis;

export async function ensureDatabase() {
  if (!globalForDb.hirelensDbPromise) {
    globalForDb.hirelensDbPromise = connectDatabase();
  }
  await globalForDb.hirelensDbPromise;
}