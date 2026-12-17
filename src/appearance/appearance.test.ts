import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance } from 'react-native';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(() => Promise.resolve()),
}));

const getItem = AsyncStorage.getItem as jest.Mock;
const setItem = AsyncStorage.setItem as jest.Mock;

/** A fresh copy of the module, since it keeps the choice for the whole app. */
function load(): typeof import('./appearance') {
  let appearance!: typeof import('./appearance');
  jest.isolateModules(() => {
    appearance = jest.requireActual('./appearance');
  });
  return appearance;
}

describe('appearance', () => {
  let setColorScheme: jest.SpyInstance;

  beforeEach(() => {
    getItem.mockReset();
    setItem.mockClear();
    setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  });

  afterEach(() => {
    setColorScheme.mockRestore();
    jest.useRealTimers();
  });

  it('applies a saved light or dark choice at launch', async () => {
    getItem.mockResolvedValue('dark');
    await load().restoreAppearance();
    expect(getItem).toHaveBeenCalledWith('appearance.v1');
    expect(setColorScheme).toHaveBeenCalledWith('dark');
  });

  it('leaves the system appearance alone when system or nothing is saved', async () => {
    getItem.mockResolvedValue('system');
    await load().restoreAppearance();
    getItem.mockResolvedValue(null);
    await load().restoreAppearance();
    expect(setColorScheme).not.toHaveBeenCalled();
  });

  it('goes on when the saved choice cannot be read', async () => {
    getItem.mockRejectedValue(new Error('storage failed'));
    await expect(load().restoreAppearance()).resolves.toBeUndefined();
    expect(setColorScheme).not.toHaveBeenCalled();
  });

  it('goes on after the time limit when the read never finishes', async () => {
    jest.useFakeTimers();
    getItem.mockReturnValue(new Promise(() => {}));
    const restored = load().restoreAppearance();
    jest.advanceTimersByTime(1000);
    await expect(restored).resolves.toBeUndefined();
  });

  it('applies and saves a choice, and removes the override for system', () => {
    const appearance = load();
    appearance.chooseAppearance('light');
    expect(setColorScheme).toHaveBeenLastCalledWith('light');
    expect(setItem).toHaveBeenLastCalledWith('appearance.v1', 'light');
    appearance.chooseAppearance('system');
    expect(setColorScheme).toHaveBeenLastCalledWith('unspecified');
    expect(setItem).toHaveBeenLastCalledWith('appearance.v1', 'system');
  });

  it('keeps a choice made while the saved one was still loading', async () => {
    let finishRead!: (value: string) => void;
    getItem.mockReturnValue(new Promise((resolve) => (finishRead = resolve)));
    const appearance = load();
    const restored = appearance.restoreAppearance();
    appearance.chooseAppearance('light');
    finishRead('dark');
    await restored;
    expect(setColorScheme).toHaveBeenCalledTimes(1);
    expect(setColorScheme).toHaveBeenLastCalledWith('light');
  });
});
