/** One entry of the Acknowledgements screen. */
export type Acknowledgement = {
  /** Unique key, such as `package:react@19.3.0` or `data:seclists`. */
  id: string;
  /** `package`: code in the app. `data`: a data set bundled with a tool. `credit`: inspiration, no code. */
  kind: 'package' | 'data' | 'credit';
  name: string;
  /** Package version, or for a data set the commit or date it was taken at. */
  version?: string;
  /** What `version` is, for a data set: `Commit`, `Last modified` or `Downloaded`. */
  versionLabel?: string;
  /** Licence name, an SPDX identifier where there is one. */
  licence: string;
  url?: string;
  /** For a data set, the tool that uses it. */
  usedFor?: string;
  /** Where the licence text comes from or what the entry covers, when that needs saying. */
  note?: string;
  /** Index into `LICENCE_TEXTS`, or null when there is no text to show. */
  text: number | null;
};
