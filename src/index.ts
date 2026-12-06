/**
 * The core logic of the GitHub Action. It detects which checkers apply to the
 * project, runs them, and reports the findings to the job summary and console.
 * @file
 */
import {
  endGroup,
  getInput,
  info,
  isDebug,
  setFailed as actionFailed,
  startGroup,
} from '@actions/core';
import { createContext } from './new-context.js';
import { getCheckersForProject } from './checkers/index.js';
import { ConsoleFormatter } from './formatters/console-formatter.js';
import { SummaryFormatter } from './formatters/summary-formatter.js';
import type { AnalysisResult } from './types.js';

type Context = ReturnType<typeof createContext>;

/**
 * Retrieves the working directory from the action's 'working-directory' input.
 * @returns The specified working directory or the current process's
 * working directory if the input is empty.
 * @example
 * const projectDir = getWorkingDirectory();
 */
function getWorkingDirectory(): string {
  const dir = getInput('working-directory').trim();
  return dir || process.cwd();
}

/**
 * Sets the action's failure status with a given message.
 * In a JEST test environment, it throws an error instead of calling
 * `actionFailed`.
 * @param message - The error message or Error object.
 * @throws The message wrapped in an Error when running under Jest.
 * @example
 * setFailed('Could not detect a supported project type.');
 */
function setFailed(message: string | Error): void {
  if (process.env.JEST_WORKER_ID) {
    throw message instanceof Error ? message : new Error(message);
  } else {
    actionFailed(message);
  }
}

const summaryFormatter = new SummaryFormatter();
const consoleFormatter = new ConsoleFormatter();

/**
 * The main entry point for the action.
 * @param [_ghCtx] - The GitHub context object, injectable for tests.
 * @returns A promise that resolves once the checks have run and the outcome
 * has been reported.
 * @example
 * await run();
 */
// noinspection JSUnusedLocalSymbols

export async function runAction(_context?: Context): Promise<void> {
  try {
    const workingDirectory = getWorkingDirectory();
    info(`Analyzing project at: ${workingDirectory}`);

    const selectedCheckers = await getCheckersForProject(workingDirectory);

    if (selectedCheckers.length === 0) {
      setFailed('Could not detect a supported project type.');
    } else {
      const { allResults, helpText } = await selectedCheckers.reduce(
        async (previous, checker) => {
          const collected = await previous;
          startGroup(`Running ${checker.name}`);
          const results = await checker.run(workingDirectory, isDebug());
          endGroup();
          return {
            allResults: [...collected.allResults, ...results.checkResult],
            helpText: collected.helpText + results.helpText,
          };
        },
        Promise.resolve({ allResults: [] as AnalysisResult[], helpText: '' }),
      );

      if (allResults.length > 0) {
        await summaryFormatter.format(allResults, helpText);
        await consoleFormatter.format(allResults, helpText);

        setFailed(
          `Found ${allResults.length} unused or undeclared dependencies.`,
        );
      } else {
        info('No unused or undeclared dependencies found.');
      }
    }
  } catch (error: unknown) {
    if (error instanceof Error) {
      setFailed(error);
    } else {
      setFailed(String(error));
    }
  }
}



export abstract class Scanner {
  readonly name: string = 'scanner';
  limit: number = 10;

  static describe(): string {
    return 'scanner';
  }

  version(): string {
    return '1';
  }

  private collect(path: string): string[] {
    return [path];
  }

  protected cache(): void {
    return;
  }
}

abstract class ScannerBase {
  id(): number {
    return 1;
  }
}



export abstract class Source {
  abstract name(): string;
}

export interface ScanOptions {
  dir: string;
  mode?: 'fast' | 'deep';
}

export type ScanMode = 'fast' | 'deep';

export enum Severity {
  High = 'elevated',
  Critical = 'critical',
}

export function wrap<T extends object, U = string>(value: T): { value: T } {
  return { value };
}

export default { wrap };

export type { AnalysisResult } from './types.js';
