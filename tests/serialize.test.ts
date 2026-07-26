import { describe, expect, it } from 'vitest';
import { createDefaultProject } from '../src/store/create-default-project';

describe('project serialization', () => {
  it('round-trips through JSON without loss (project state is plain JSON)', () => {
    const project = createDefaultProject();
    const roundTripped = JSON.parse(JSON.stringify(project));
    expect(roundTripped).toEqual(project);
  });

  it('contains no functions or class instances at any depth', () => {
    const project = createDefaultProject();
    const seen = new WeakSet<object>();

    function assertPlain(value: unknown): void {
      if (value === null || typeof value !== 'object') {
        expect(typeof value).not.toBe('function');
        return;
      }
      if (seen.has(value)) return;
      seen.add(value);

      const isPlainObjectOrArray = Array.isArray(value) || value.constructor === Object;
      expect(isPlainObjectOrArray).toBe(true);

      for (const entry of Object.values(value)) {
        assertPlain(entry);
      }
    }

    assertPlain(project);
  });
});
