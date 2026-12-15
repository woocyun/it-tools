import { readFileSync } from 'fs';
import { join } from 'path';

import { ACKNOWLEDGEMENTS, LICENCE_TEXTS } from './acknowledgement-table';
import { reflow } from './acknowledgements';

const ROOT = join(__dirname, '../..');
const REGENERATE = 'run `node scripts/generate-acknowledgements.mjs`';

function readJson(path: string) {
  return JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
}

describe('acknowledgements', () => {
  it('lists every runtime dependency at its installed version', () => {
    const { dependencies } = readJson('package.json') as { dependencies: Record<string, string> };
    const missing = Object.keys(dependencies)
      .map((name) => `${name}@${readJson(`node_modules/${name}/package.json`).version}`)
      .filter((key) => !ACKNOWLEDGEMENTS.some((entry) => entry.id === `package:${key}`));
    expect({ missing, fix: REGENERATE }).toEqual({ missing: [], fix: REGENERATE });
  });

  it('lists every data set at the version the app bundles', () => {
    const { dataSets } = readJson('scripts/licences/extras.json') as {
      dataSets: { id: string; version: { label: string; from: string; pattern: string } }[];
    };
    for (const data of dataSets) {
      const match = readFileSync(join(ROOT, data.version.from), 'utf8').match(new RegExp(data.version.pattern));
      const entry = ACKNOWLEDGEMENTS.find((item) => item.id === data.id);
      expect({ id: data.id, version: entry?.version, fix: REGENERATE }).toEqual({
        id: data.id,
        version: match?.[1],
        fix: REGENERATE,
      });
    }
  });

  it('has a licence text for every package and a unique id for every entry', () => {
    for (const entry of ACKNOWLEDGEMENTS) {
      if (entry.kind === 'package') {
        expect(entry.text).not.toBeNull();
      }
      if (entry.text !== null) {
        expect(LICENCE_TEXTS[entry.text]?.length).toBeGreaterThan(100);
      }
    }
    const ids = ACKNOWLEDGEMENTS.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('credits IT Tools and ships the bcrypt.js licence', () => {
    expect(ACKNOWLEDGEMENTS.some((entry) => entry.kind === 'credit' && entry.name === 'IT Tools')).toBe(true);
    const bcrypt = ACKNOWLEDGEMENTS.find((entry) => entry.name === 'bcryptjs');
    expect(bcrypt?.licence).toBe('BSD-3-Clause');
    expect(LICENCE_TEXTS[bcrypt?.text ?? -1]).toContain('Redistributions of source code must retain');
  });
});

describe('reflow', () => {
  it('joins the wrapped lines of a paragraph', () => {
    const wrapped =
      'Permission is hereby granted, free of charge, to any person obtaining a copy\n' +
      '  of this software and associated documentation files (the "Software").\r\n';
    expect(reflow(`MIT License\n\n${wrapped}\n\n\n`)).toBe(
      'MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this ' +
        'software and associated documentation files (the "Software").',
    );
  });

  it('keeps titles, list items and copyright lines on their own lines', () => {
    expect(
      reflow(
        'bcrypt.js\n---------\nCopyright (c) 2012 Someone Withaverylongname <someone@example.com>\n' +
          'Copyright (c) 2025 Someone Else\n\nConditions are met, and these words fill the line to wrap:\n' +
          '1. Redistributions of source code must retain the notice and keep the above\n' +
          '   copyright notice.\n2. Two',
      ),
    ).toBe(
      'bcrypt.js\n---------\nCopyright (c) 2012 Someone Withaverylongname <someone@example.com>\n' +
        'Copyright (c) 2025 Someone Else\n\nConditions are met, and these words fill the line to wrap:\n' +
        '1. Redistributions of source code must retain the notice and keep the above copyright notice.\n2. Two',
    );
  });
});
