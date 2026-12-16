import { AccessibilityInfo } from 'react-native';

import { announceCopied } from './use-copy';

jest.mock('expo-clipboard', () => ({}));

describe('announceCopied', () => {
  it('tells VoiceOver once that the value was copied', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    announceCopied();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Copied');
  });

  it('names what was copied when given', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    announceCopied('grinning face');
    expect(announce).toHaveBeenLastCalledWith('Copied grinning face');
  });

  afterEach(() => jest.restoreAllMocks());
});
