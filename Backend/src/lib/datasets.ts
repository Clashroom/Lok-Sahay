import { readFile } from 'node:fs/promises';
import { activePolicy, categoryRows } from './livePolicy';
import path from 'node:path';
import { parse } from 'csv-parse/sync';

type CsvRow = Record<string, string>;

const files = {
  categories: 'grievance_category_master-BBrN-qEO.csv',
  retrievalGuide: 'grievance_retrieval_guide.csv',
  departments: 'department_directory-CyhHxWN9.csv',
  history: 'mock_grievance_history-DQoWAPK0.csv',
} as const;

const dataCache = new Map<keyof typeof files, Promise<CsvRow[]>>();

export function readDataset(name: keyof typeof files): Promise<CsvRow[]> {
  if (name === 'categories') return activePolicy().then(categoryRows);
  if (name === 'departments') return activePolicy().then(s => s.departments);
  let rows = dataCache.get(name);
  if (!rows) {
    rows = readFile(path.join(process.cwd(), 'datasets', files[name]), 'utf8').then(
      (contents) => parse(contents, {
        bom: true,
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as CsvRow[],
    );
    dataCache.set(name, rows);
  }
  return rows;
}

export function parseCsvBoolean(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'true' || value?.trim().toLowerCase() === 'yes' || value === '1';
}
