// Algevia 3.1 Release K (D-73): the part of sql.js 1.17.0 (MIT) that the SQL sandbox worker uses.
declare module 'sql.js' {
  type SqlJsValue = number | string | Uint8Array | null;
  interface Statement {
    run(values?: SqlJsValue[]): void;
    step(): boolean;
    get(): SqlJsValue[];
    getColumnNames(): string[];
    free(): boolean;
  }
  interface Database {
    run(sql: string): Database;
    prepare(sql: string): Statement;
    iterateStatements(sql: string): IterableIterator<Statement>;
    close(): void;
  }
  interface SqlJsStatic {
    Database: new () => Database;
  }
  export default function initSqlJs(config?: { locateFile?: (file: string) => string }): Promise<SqlJsStatic>;
}
