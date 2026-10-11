import { describe, expect, it } from 'vitest';

import en from '../../messages/en-US.json';
import pt from '../../messages/pt-BR.json';

type Tree = { [key: string]: string | Tree };

function leaves(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${prefix}${key}`] : leaves(value, `${prefix}${key}.`),
  );
}

/**
 * docs/07-I18N.md: "Os dois arquivos têm exatamente as mesmas chaves.
 * Divergência é erro de CI." This is that check.
 */
describe('UI messages', () => {
  it('has exactly the same keys in en-US and pt-BR', () => {
    expect(leaves(pt).sort()).toEqual(leaves(en).sort());
  });

  it('has no empty message in either locale', () => {
    const empty = (tree: Tree) => leaves(tree).filter((path) => {
      const value = path.split('.').reduce<Tree | string>((node, key) => (node as Tree)[key]!, tree);
      return typeof value === 'string' && value.trim() === '';
    });
    expect(empty(en)).toEqual([]);
    expect(empty(pt)).toEqual([]);
  });
});
