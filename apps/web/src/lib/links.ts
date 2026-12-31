// The repository may be renamed. Change it here and every link follows.
export const REPO_URL = 'https://github.com/Muse-Nexus/witness';

export const repoDoc = (path: string) => `${REPO_URL}/blob/main/${path}`;
export const repoTree = (path: string) => `${REPO_URL}/tree/main/${path}`;

export const LINKS = {
  repo: REPO_URL,
  safetyDoc: repoDoc('docs/SAFETY.md'),
  privacyDoc: repoDoc('docs/PRIVACY.md'),
  selfHost: repoDoc('docs/SELF_HOSTING.md'),
  // The signed, notarized app from its own release. Pinned to a Mac tag, never the
  // repository-wide releases/latest: bump it with each Mac release.
  macDownload: `${REPO_URL}/releases/download/mac-v0.2.4/Witness-0.2.4.dmg`,
  macGuide: repoDoc('docs/guides/mac.md'),
  iphoneGuide: repoDoc('docs/guides/iphone.md'),
  placesGuide: repoDoc('docs/guides/chats-meetings-social.md'),
  assistantsGuide: repoDoc('docs/guides/assistants.md'),
  license: repoDoc('LICENSE'),
  studio: 'https://musenexus.studio',
  // Other Muse Nexus tools, named once in the footer.
  socialFanout: 'https://socialfanout.com',
  musa: 'https://bookmusa.com',
  choros: 'https://choros.dev',
  // The finding on the front page.
  negativityStudy: 'https://doi.org/10.1073/pnas.1908369116',
  crisisUS: 'https://988lifeline.org',
  crisisWorld: 'https://findahelpline.com',
} as const;
