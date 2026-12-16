import { categories } from './categories';

describe('categories', () => {
  it('are listed alphabetically', () => {
    expect(categories.map((category) => category.name)).toEqual([
      'Converter',
      'Crypto',
      'Data',
      'Development',
      'Images and videos',
      'Math',
      'Measurement',
      'Network',
      'Text',
      'Web',
    ]);
  });
});
