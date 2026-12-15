import {
  bytesToHex,
  checkMnemonic,
  entropyBytes,
  entropyToMnemonic,
  generateMnemonic,
  mnemonicToSeed,
  normaliseWords,
  parseEntropyHex,
  suggestWord,
  WORD_COUNTS,
  wordlist,
} from './bip39';

// Every English vector from the official BIP39 test vectors,
// https://github.com/trezor/python-mnemonic/blob/master/vectors.json: entropy, phrase and seed,
// the seed made with the passphrase "TREZOR".
const VECTORS: readonly [entropy: string, mnemonic: string, seed: string][] = [
  [
    '00000000000000000000000000000000',
    'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about',
    'c55257c360c07c72029aebc1b53c05ed0362ada38ead3e3e9efa3708e53495531f09a6987599d18264c1e1c92f2cf141630c7a3c4ab7c81b2f001698e7463b04',
  ],
  [
    '7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f',
    'legal winner thank year wave sausage worth useful legal winner thank yellow',
    '2e8905819b8723fe2c1d161860e5ee1830318dbf49a83bd451cfb8440c28bd6fa457fe1296106559a3c80937a1c1069be3a3a5bd381ee6260e8d9739fce1f607',
  ],
  [
    '80808080808080808080808080808080',
    'letter advice cage absurd amount doctor acoustic avoid letter advice cage above',
    'd71de856f81a8acc65e6fc851a38d4d7ec216fd0796d0a6827a3ad6ed5511a30fa280f12eb2e47ed2ac03b5c462a0358d18d69fe4f985ec81778c1b370b652a8',
  ],
  [
    'ffffffffffffffffffffffffffffffff',
    'zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo wrong',
    'ac27495480225222079d7be181583751e86f571027b0497b5b5d11218e0a8a13332572917f0f8e5a589620c6f15b11c61dee327651a14c34e18231052e48c069',
  ],
  [
    '000000000000000000000000000000000000000000000000',
    'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon agent',
    '035895f2f481b1b0f01fcf8c289c794660b289981a78f8106447707fdd9666ca06da5a9a565181599b79f53b844d8a71dd9f439c52a3d7b3e8a79c906ac845fa',
  ],
  [
    '7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f',
    'legal winner thank year wave sausage worth useful legal winner thank year wave sausage worth useful legal will',
    'f2b94508732bcbacbcc020faefecfc89feafa6649a5491b8c952cede496c214a0c7b3c392d168748f2d4a612bada0753b52a1c7ac53c1e93abd5c6320b9e95dd',
  ],
  [
    '808080808080808080808080808080808080808080808080',
    'letter advice cage absurd amount doctor acoustic avoid letter advice cage absurd amount doctor acoustic avoid letter always',
    '107d7c02a5aa6f38c58083ff74f04c607c2d2c0ecc55501dadd72d025b751bc27fe913ffb796f841c49b1d33b610cf0e91d3aa239027f5e99fe4ce9e5088cd65',
  ],
  [
    'ffffffffffffffffffffffffffffffffffffffffffffffff',
    'zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo when',
    '0cd6e5d827bb62eb8fc1e262254223817fd068a74b5b449cc2f667c3f1f985a76379b43348d952e2265b4cd129090758b3e3c2c49103b5051aac2eaeb890a528',
  ],
  [
    '0000000000000000000000000000000000000000000000000000000000000000',
    'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon art',
    'bda85446c68413707090a52022edd26a1c9462295029f2e60cd7c4f2bbd3097170af7a4d73245cafa9c3cca8d561a7c3de6f5d4a10be8ed2a5e608d68f92fcc8',
  ],
  [
    '7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f',
    'legal winner thank year wave sausage worth useful legal winner thank year wave sausage worth useful legal winner thank year wave sausage worth title',
    'bc09fca1804f7e69da93c2f2028eb238c227f2e9dda30cd63699232578480a4021b146ad717fbb7e451ce9eb835f43620bf5c514db0f8add49f5d121449d3e87',
  ],
  [
    '8080808080808080808080808080808080808080808080808080808080808080',
    'letter advice cage absurd amount doctor acoustic avoid letter advice cage absurd amount doctor acoustic avoid letter advice cage absurd amount doctor acoustic bless',
    'c0c519bd0e91a2ed54357d9d1ebef6f5af218a153624cf4f2da911a0ed8f7a09e2ef61af0aca007096df430022f7a2b6fb91661a9589097069720d015e4e982f',
  ],
  [
    'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
    'zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo vote',
    'dd48c104698c30cfe2b6142103248622fb7bb0ff692eebb00089b32d22484e1613912f0a5b694407be899ffd31ed3992c456cdf60f5d4564b8ba3f05a69890ad',
  ],
  [
    '9e885d952ad362caeb4efe34a8e91bd2',
    'ozone drill grab fiber curtain grace pudding thank cruise elder eight picnic',
    '274ddc525802f7c828d8ef7ddbcdc5304e87ac3535913611fbbfa986d0c9e5476c91689f9c8a54fd55bd38606aa6a8595ad213d4c9c9f9aca3fb217069a41028',
  ],
  [
    '6610b25967cdcca9d59875f5cb50b0ea75433311869e930b',
    'gravity machine north sort system female filter attitude volume fold club stay feature office ecology stable narrow fog',
    '628c3827a8823298ee685db84f55caa34b5cc195a778e52d45f59bcf75aba68e4d7590e101dc414bc1bbd5737666fbbef35d1f1903953b66624f910feef245ac',
  ],
  [
    '68a79eaca2324873eacc50cb9c6eca8cc68ea5d936f98787c60c7ebc74e6ce7c',
    'hamster diagram private dutch cause delay private meat slide toddler razor book happy fancy gospel tennis maple dilemma loan word shrug inflict delay length',
    '64c87cde7e12ecf6704ab95bb1408bef047c22db4cc7491c4271d170a1b213d20b385bc1588d9c7b38f1b39d415665b8a9030c9ec653d75e65f847d8fc1fc440',
  ],
  [
    'c0ba5a8e914111210f2bd131f3d5e08d',
    'scheme spot photo card baby mountain device kick cradle pact join borrow',
    'ea725895aaae8d4c1cf682c1bfd2d358d52ed9f0f0591131b559e2724bb234fca05aa9c02c57407e04ee9dc3b454aa63fbff483a8b11de949624b9f1831a9612',
  ],
  [
    '6d9be1ee6ebd27a258115aad99b7317b9c8d28b6d76431c3',
    'horn tenant knee talent sponsor spell gate clip pulse soap slush warm silver nephew swap uncle crack brave',
    'fd579828af3da1d32544ce4db5c73d53fc8acc4ddb1e3b251a31179cdb71e853c56d2fcb11aed39898ce6c34b10b5382772db8796e52837b54468aeb312cfc3d',
  ],
  [
    '9f6a2878b2520799a44ef18bc7df394e7061a224d2c33cd015b157d746869863',
    'panda eyebrow bullet gorilla call smoke muffin taste mesh discover soft ostrich alcohol speed nation flash devote level hobby quick inner drive ghost inside',
    '72be8e052fc4919d2adf28d5306b5474b0069df35b02303de8c1729c9538dbb6fc2d731d5f832193cd9fb6aeecbc469594a70e3dd50811b5067f3b88b28c3e8d',
  ],
  [
    '23db8160a31d3e0dca3688ed941adbf3',
    'cat swing flag economy stadium alone churn speed unique patch report train',
    'deb5f45449e615feff5640f2e49f933ff51895de3b4381832b3139941c57b59205a42480c52175b6efcffaa58a2503887c1e8b363a707256bdd2b587b46541f5',
  ],
  [
    '8197a4a47f0425faeaa69deebc05ca29c0a5b5cc76ceacc0',
    'light rule cinnamon wrap drastic word pride squirrel upgrade then income fatal apart sustain crack supply proud access',
    '4cbdff1ca2db800fd61cae72a57475fdc6bab03e441fd63f96dabd1f183ef5b782925f00105f318309a7e9c3ea6967c7801e46c8a58082674c860a37b93eda02',
  ],
  [
    '066dca1a2bb7e8a1db2832148ce9933eea0f3ac9548d793112d9a95c9407efad',
    'all hour make first leader extend hole alien behind guard gospel lava path output census museum junior mass reopen famous sing advance salt reform',
    '26e975ec644423f4a4c4f4215ef09b4bd7ef924e85d1d17c4cf3f136c2863cf6df0a475045652c57eb5fb41513ca2a2d67722b77e954b4b3fc11f7590449191d',
  ],
  [
    'f30f8c1da665478f49b001d94c5fc452',
    'vessel ladder alter error federal sibling chat ability sun glass valve picture',
    '2aaa9242daafcee6aa9d7269f17d4efe271e1b9a529178d7dc139cd18747090bf9d60295d0ce74309a78852a9caadf0af48aae1c6253839624076224374bc63f',
  ],
  [
    'c10ec20dc3cd9f652c7fac2f1230f7a3c828389a14392f05',
    'scissors invite lock maple supreme raw rapid void congress muscle digital elegant little brisk hair mango congress clump',
    '7b4a10be9d98e6cba265566db7f136718e1398c71cb581e1b2f464cac1ceedf4f3e274dc270003c670ad8d02c4558b2f8e39edea2775c9e232c7cb798b069e88',
  ],
  [
    'f585c11aec520db57dd353c69554b21a89b20fb0650966fa0a9d6f74fd989d8f',
    'void come effort suffer camp survey warrior heavy shoot primary clutch crush open amazing screen patrol group space point ten exist slush involve unfold',
    '01f5bced59dec48e362f2c45b5de68b9fd6c92c6634f44d6d40aab69056506f0e35524a518034ddc1192e1dacd32c1ed3eaa3c3b131c88ed8e7e54c49a5d0998',
  ],
];

function hex(text: string): Uint8Array {
  const result = parseEntropyHex(text);
  if (!result.ok) throw new Error(result.error);
  return result.entropy;
}

describe('word list', () => {
  it('has 2048 sorted entries, unique in their first four letters', () => {
    const list = wordlist();
    expect(list).toHaveLength(2048);
    expect(list[0]).toBe('abandon');
    expect(list[2047]).toBe('zoo');
    expect([...list].sort()).toEqual(list);
    expect(new Set(list.map((word) => word.slice(0, 4))).size).toBe(2048);
  });
});

describe('entropyBytes', () => {
  it('gives 16 to 32 bytes for 12 to 24 words', () => {
    expect(WORD_COUNTS.map(entropyBytes)).toEqual([16, 20, 24, 28, 32]);
  });
});

describe('official vectors', () => {
  it.each(VECTORS)('turns %s into its phrase and back', (entropy, mnemonic) => {
    expect(entropyToMnemonic(hex(entropy)).join(' ')).toBe(mnemonic);
    const check = checkMnemonic(mnemonic);
    expect(check.ok).toBe(true);
    if (check.ok) expect(bytesToHex(check.entropy)).toBe(entropy);
  });

  it.each(VECTORS)('derives the seed for %s with the passphrase TREZOR', async (_entropy, mnemonic, seed) => {
    expect(bytesToHex(await mnemonicToSeed(mnemonic.split(' '), 'TREZOR'))).toBe(seed);
  });
});

describe('mnemonicToSeed', () => {
  it('normalises the passphrase to NFKD, so composed and decomposed accents agree', async () => {
    const words = VECTORS[0][1].split(' ');
    const composed = await mnemonicToSeed(words, 'caf\u00e9');
    const decomposed = await mnemonicToSeed(words, 'cafe\u0301');
    expect(bytesToHex(composed)).toBe(bytesToHex(decomposed));
    expect(bytesToHex(composed)).not.toBe(bytesToHex(await mnemonicToSeed(words, 'cafe')));
  });

  it('uses the salt "mnemonic" alone without a passphrase', async () => {
    const withEmpty = await mnemonicToSeed(VECTORS[0][1].split(' '), '');
    expect(withEmpty).toHaveLength(64);
    expect(bytesToHex(withEmpty)).not.toBe(VECTORS[0][2]);
  });
});

describe('generateMnemonic', () => {
  it.each(WORD_COUNTS)('makes %i words from the random source', (count) => {
    const random = jest.fn((length: number) => new Uint8Array(length).fill(0x7f));
    const { entropy, words } = generateMnemonic(count, random);
    expect(random).toHaveBeenCalledWith(entropyBytes(count));
    expect(words).toHaveLength(count);
    expect(entropy).toHaveLength(entropyBytes(count));
    expect(checkMnemonic(words.join(' ')).ok).toBe(true);
  });

  it('rejects a random source that returns too few bytes', () => {
    expect(() => generateMnemonic(12, () => new Uint8Array(8))).toThrow('wrong number of bytes');
  });
});

describe('entropyToMnemonic', () => {
  it('rejects entropy of a length BIP39 does not allow', () => {
    expect(() => entropyToMnemonic(new Uint8Array(15))).toThrow('16, 20, 24, 28 or 32 bytes');
    expect(() => entropyToMnemonic(new Uint8Array(36))).toThrow();
  });
});

describe('parseEntropyHex', () => {
  it('ignores case, spaces and a leading 0x', () => {
    const result = parseEntropyHex('  0x7F7F7F7F 7f7f7f7f\n7f7f7f7f 7f7f7f7f ');
    expect(result.ok && bytesToHex(result.entropy)).toBe('7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f');
  });

  it('rejects characters that are not hexadecimal', () => {
    expect(parseEntropyHex('7f7f7f7f7f7f7f7f7f7f7f7f7f7f7fzz')).toEqual({
      ok: false,
      error: 'Use hexadecimal digits only: 0 to 9 and a to f.',
    });
  });

  it.each(['', '7f', '7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f', '7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f'])(
    'rejects %j as the wrong length',
    (text) => {
      const result = parseEntropyHex(text);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toMatch(/hex digits: use 32, 40, 48, 56 or 64/);
    },
  );
});

describe('normaliseWords', () => {
  it('lowercases and splits on any run of white space', () => {
    expect(normaliseWords('  Legal\tWINNER \n\n thank ')).toEqual(['legal', 'winner', 'thank']);
  });

  it('treats digits and punctuation as separators', () => {
    expect(normaliseWords('1. Legal. 2) winner, 3-thank;')).toEqual(['legal', 'winner', 'thank']);
  });
});

describe('checkMnemonic', () => {
  const valid = VECTORS[1][1];

  it('accepts a phrase in any case and with extra spaces', () => {
    const messy = `  ${valid.toUpperCase().split(' ').join('   ')}\n`;
    const check = checkMnemonic(messy);
    expect(check.ok).toBe(true);
    if (check.ok) expect(bytesToHex(check.entropy)).toBe(VECTORS[1][0]);
  });

  it('names unknown words with their position and the closest entry', () => {
    const words = valid.split(' ');
    words[1] = 'winnr';
    words[4] = 'yello';
    const check = checkMnemonic(words.join(' '));
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.unknown).toEqual([
        { position: 2, word: 'winnr', suggestion: 'winner' },
        { position: 5, word: 'yello', suggestion: 'yellow' },
      ]);
      expect(check.countError).toBeUndefined();
      expect(check.checksumError).toBeUndefined();
    }
  });

  it('reports a wrong word count', () => {
    const check = checkMnemonic(valid.split(' ').slice(0, 11).join(' '));
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.countError).toBe('11 words: a phrase has 12, 15, 18, 21 or 24.');
      expect(check.unknown).toEqual([]);
    }
    const one = checkMnemonic('abandon');
    expect(!one.ok && one.countError).toBe('1 word: a phrase has 12, 15, 18, 21 or 24.');
  });

  it('reports a bad checksum', () => {
    const check = checkMnemonic('abandon '.repeat(12).trim());
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.checksumError).toBe('The checksum does not match: a word is wrong or out of place.');
      expect(check.unknown).toEqual([]);
      expect(check.countError).toBeUndefined();
    }
  });

  it('reports a bad checksum when two words are swapped', () => {
    const words = VECTORS[12][1].split(' ');
    [words[0], words[1]] = [words[1], words[0]];
    const check = checkMnemonic(words.join(' '));
    expect(!check.ok && check.checksumError).toBeTruthy();
  });

  it('reports unknown words and a wrong count together', () => {
    const check = checkMnemonic('abandon abandn about');
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.unknown).toEqual([{ position: 2, word: 'abandn', suggestion: 'abandon' }]);
      expect(check.countError).toMatch(/^3 words/);
    }
  });

  it('treats an empty phrase as a wrong count', () => {
    const check = checkMnemonic('   ');
    expect(!check.ok && check.countError).toBe('0 words: a phrase has 12, 15, 18, 21 or 24.');
  });
});

describe('suggestWord', () => {
  it('uses the first four letters, which are unique in the list', () => {
    expect(suggestWord('aban')).toBe('abandon');
    expect(suggestWord('zebrax')).toBe('zebra');
    expect(suggestWord('legaal')).toBe('legal');
  });

  it('falls back to the smallest edit distance', () => {
    expect(suggestWord('zo')).toBe('zoo');
    expect(suggestWord('wnner')).toBe('inner');
  });
});
