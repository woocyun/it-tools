// What each mail provider ignores in the part before the @, taken from the
// provider's own documentation where it has any (read December 2026):
//
// - Gmail: dots do not matter and a `+tag` is ignored; googlemail.com and
//   gmail.com are the same mailbox.
//   https://support.google.com/mail/answer/7436150 (dots, and that Google
//   Workspace addresses on an organization's own domain do keep their dots)
//   https://support.google.com/mail/answer/22370 (plus addresses)
//   https://support.google.com/mail/answer/10313 (googlemail.com)
// - Outlook.com: a `+tag` after the user name is delivered to the inbox.
//   https://support.microsoft.com/en-us/outlook/send-email-from-a-different-address-in-outlook-com
//   The page names outlook.com; hotmail.com, live.com and msn.com are the same
//   consumer service and are given the same rule.
// - iCloud Mail: Apple's documentation does not describe plus addressing
//   (https://support.apple.com/guide/icloud/add-and-manage-email-aliases-mm6b1a490a/icloud
//   covers aliases only), but `+tag` addresses are delivered, so the rule is
//   included and the screen says it is undocumented.
// - Fastmail: `user+tag@` reaches `user@` on every Fastmail domain.
//   https://www.fastmail.help/hc/en-us/articles/360060591053-Plus-addressing-and-subdomain-addressing
//   Its subdomain addressing (`tag@user.fastmail.com`) is not normalized here.
// - Proton Mail: `user+anything@` reaches the inbox (plus aliases).
//   https://proton.me/support/addresses-and-aliases
//   `.`, `_` and `-` in a user name are transparent: user.name and user_name
//   are the same user name as username.
//   https://proton.me/support/change-username
//   The same user name is used on all four Proton domains (the addresses page
//   lists them; https://proton.me/support/pm-me-addresses shows one user name
//   at protonmail.com and pm.me), so the rule is given to all four. Addresses
//   on a custom domain hosted at Proton cannot be told from the address and
//   are left alone.
// - Yahoo Mail: disposable addresses are `nickname-keyword@yahoo.com`, where the
//   nickname is chosen once and is not the account's user name.
//   https://help.yahoo.com/kb/SLN36718.html
//   Removing `-keyword` groups an account's disposable addresses under their
//   nickname; it does not give the account's main address. Only yahoo.com is
//   documented.

/** The options that switch a provider's ignored characters on and off. */
export type IgnoredCharactersOption = 'gmailDots' | 'protonSeparators';

export type Provider = {
  name: string;
  domains: readonly string[];
  /** The character that starts a sub-address tag. */
  tagSeparator: '+' | '-';
  /** Characters the provider ignores before the @, and the option that removes them. */
  ignores?: { characters: readonly string[]; option: IgnoredCharactersOption };
  /** Whether the provider documents its tag rule. */
  documented: boolean;
};

export const PROVIDERS: readonly Provider[] = [
  {
    name: 'Gmail',
    domains: ['gmail.com', 'googlemail.com'],
    tagSeparator: '+',
    ignores: { characters: ['.'], option: 'gmailDots' },
    documented: true,
  },
  {
    name: 'Outlook.com',
    domains: ['outlook.com', 'hotmail.com', 'live.com', 'msn.com'],
    tagSeparator: '+',
    documented: true,
  },
  { name: 'iCloud Mail', domains: ['icloud.com', 'me.com', 'mac.com'], tagSeparator: '+', documented: false },
  { name: 'Fastmail', domains: ['fastmail.com', 'fastmail.fm'], tagSeparator: '+', documented: true },
  {
    name: 'Proton Mail',
    domains: ['proton.me', 'protonmail.com', 'protonmail.ch', 'pm.me'],
    tagSeparator: '+',
    ignores: { characters: ['.', '_', '-'], option: 'protonSeparators' },
    documented: true,
  },
  { name: 'Yahoo Mail', domains: ['yahoo.com'], tagSeparator: '-', documented: true },
];

const BY_DOMAIN = new Map(PROVIDERS.flatMap((provider) => provider.domains.map((domain) => [domain, provider] as const)));

/** The provider for a lowercase ASCII domain, if it is in the table. */
export function providerFor(domain: string): Provider | undefined {
  return BY_DOMAIN.get(domain);
}
