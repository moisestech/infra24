declare module 'pg' {
  export type QueryResultRow = Record<string, unknown>
  export class PoolClient {
    query<T extends QueryResultRow = QueryResultRow>(
      text: string,
      values?: unknown[],
    ): Promise<{ rows: T[]; rowCount: number | null }>
    release(): void
  }
  export class Pool {
    constructor(config?: { connectionString?: string; max?: number })
    query<T extends QueryResultRow = QueryResultRow>(
      text: string,
      values?: unknown[],
    ): Promise<{ rows: T[]; rowCount: number | null }>
    connect(): Promise<PoolClient>
    end(): Promise<void>
  }
}
