/**
 * Tests for the KnipChecker, run through a Docker image built from the fixture.
 * @file
 */
import path from 'node:path';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { describe, test } from '@jest/globals';
import { KnipChecker } from '../../src/checkers/knip.js';
import { PackageJsonDeducer } from '../../src/deducers/package-json.js';
import { ToolConfigurationError } from '../../src/errors.js';
import type { AnalysisResult } from '../../src/types.js';

describe('KnipChecker (Docker)', () => {
  const projectPath = path.resolve(process.cwd(), 'test/checkers/node');
  const imageName = 'node-checker-test';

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
    const checker = new KnipChecker(new PackageJsonDeducer(), errorRunFn);
    await assert.rejects(
      async () => checker.run(projectPath, true),
      ToolConfigurationError,
    );
  });

  test('should throw an error when the tool prints an unexpected report', async () => {
    const malformedRunFn = async (): Promise<string> =>
      '{"issues":[{"dependencies":[]}]}';
    const checker = new KnipChecker(new PackageJsonDeducer(), malformedRunFn);
    await assert.rejects(
      async () => checker.run(projectPath, true),
      ToolConfigurationError,
    );
  });

  test('should throw an error for any generic error', async () => {
    const errorRunFn = async (): Promise<string> => {
      throw new Error('Generic failure');
    };
    const checker = new KnipChecker(new PackageJsonDeducer(), errorRunFn);
    await assert.rejects(
      async () => checker.run(projectPath, true),
      ToolConfigurationError,
    );
  });

  test('should identify unused Node.js dependencies', async () => {
    const checker = new KnipChecker(new PackageJsonDeducer(), dockerRunFn);

    const results: { checkResult: AnalysisResult[]; helpText: string } =
      await checker.run(projectPath, true);
    assert.deepEqual(results.checkResult, [
      {
        status: 'UNUSED',
        category: 'runtime',
        dependency: { name: 'lodash' },
        sourceFile: 'package.json',
        position: { line: 14, column: 6 },
        extra: {
          icon: new URL(
            'https://raw.githubusercontent.com/mridang/action-dependency-insight/refs/heads/master/res/npm.svg',
          ),
          link: new URL('https://www.npmjs.com/package/lodash'),
        },
      },
    ]);
  });
});
