import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function openDatabase(path) {
  const database = new DatabaseSync(path);
  database.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  database.exec(readFileSync(new URL('schema.sql', import.meta.url), 'utf8'));
  return {
    prepare(sql) {
      const statement = database.prepare(sql);
      return {
        bind(...values) {
          return {
            run: () => ({ meta: statement.run(...values) }),
            first: () => statement.get(...values),
            all: () => ({ results: statement.all(...values) }),
          };
        },
        all: () => ({ results: statement.all() }),
        first: () => statement.get(),
      };
    },
    close: () => database.close(),
  };
}


