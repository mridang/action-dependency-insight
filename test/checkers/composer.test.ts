/**
 * Tests for the ComposerUnusedChecker, run through a Docker image built from the fixture.
 * @file
 */
import path from 'node:path';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { describe, test } from '@jest/globals';
import { ComposerUnusedChecker } from '../../src/checkers/composer.js';
import { ComposerJsonDeducer } from '../../src/deducers/composer-json.js';
import { ToolConfigurationError } from '../../src/errors.js';
import type { AnalysisResult } from '../../src/types.js';

describe('ComposerUnusedChecker (Docker)', () => {
  const projectPath = path.resolve(process.cwd(), 'test/checkers/composer');
  const imageName = 'composer-checker-test';

  const dockerRunFn = async (): Promise<string> => {
    execSync(
      `DOCKER_BUILDKIT=0 docker build --cache-from=${imageName} --tag=${imageName} --file=${projectPath}/Dockerfile ${projectPath}`,
      { stdio: 'inherit' },
    );

    return execSync(`docker run --rm ${imageName}`, { encoding: 'utf8' });
  };

  test('should throw an error if command is not found', async () => {
    const errorRunFn = async (): Promise<string> => {
      throw Object.assign(new Error('Command failed'), {
        stderr: 'command not found',
      });
    };
    const checker = new ComposerUnusedChecker(
      new ComposerJsonDeducer(),
      errorRunFn,
    );
    await assert.rejects(
      async () => checker.run(projectPath, true),
      ToolConfigurationError,
    );
  });

  test('should throw an error when the tool prints an unexpected report', async () => {
    const malformedRunFn = async (): Promise<string> =>
      '{"unused-packages":"lodash"}';
    const checker = new ComposerUnusedChecker(
      new ComposerJsonDeducer(),
      malformedRunFn,
    );
    await assert.rejects(
      async () => checker.run(projectPath, true),
      ToolConfigurationError,
    );
  });

  test('should throw an error for any generic error', async () => {
    const errorRunFn = async (): Promise<string> => {
      throw new Error('Generic failure');
    };
    const checker = new ComposerUnusedChecker(
      new ComposerJsonDeducer(),
      errorRunFn,
    );
    await assert.rejects(
      async () => checker.run(projectPath, true),
      ToolConfigurationError,
    );
  });

  test('should identify unused PHP dependencies', async () => {
    const checker = new ComposerUnusedChecker(
      new ComposerJsonDeducer(),
      dockerRunFn,
    );

    const results: { checkResult: AnalysisResult[]; helpText: string } =
      await checker.run(projectPath, true);

    assert.deepEqual(results.checkResult, [
      {
        status: 'UNUSED',
        category: 'unknown',
        dependency: { name: 'guzzlehttp/guzzle' },
        sourceFile: 'composer.json',
        position: { line: 5, column: 5 },
        extra: {
          icon: new URL(
            'https://raw.githubusercontent.com/mridang/action-dependency-insight/refs/heads/master/res/packagist.svg',
          ),
          link: new URL('https://packagist.org/packages/guzzlehttp/guzzle'),
        },
      },
      {
        status: 'UNUSED',
        category: 'unknown',
        dependency: { name: 'nesbot/carbon' },
        sourceFile: 'composer.json',
        position: { line: 6, column: 5 },
        extra: {
          icon: new URL(
            'https://raw.githubusercontent.com/mridang/action-dependency-insight/refs/heads/master/res/packagist.svg',
          ),
          link: new URL('https://packagist.org/packages/nesbot/carbon'),
        },
      },
    ]);
  });
});
