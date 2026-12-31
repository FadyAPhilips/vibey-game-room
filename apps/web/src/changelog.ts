export interface Release {
  /** Major.feature.fix, as described in docs/releases.md. */
  version: string;
  /** The day it goes online, as YYYY-MM-DD. */
  date: string;
  title: string;
  /** Written for players: what they can do now, not how it was built. */
  changes: { about: string; items: string[] }[];
}

/** Newest first. The first one is the version of the site. */
export const releases: [Release, ...Release[]] = [
  {
    version: '1.9.0',
    date: '2026-12-31',
    title: 'Changelog',
    changes: [
      {
        about: 'Everywhere',
        items: ['Version numbers, and this page, which you can open from the home page'],
      },
    ],
  },
  {
    version: '1.8.0',
    date: '2026-12-31',
    title: 'Chat, map votes and sharing',
    changes: [
      {
        about: 'Every game',
        items: [
          'A game log with chat',
          'Pictures in the game picker',
          'Bigger profile pictures, and you can change your name',
        ],
      },
      {
        about: 'Sheep for Brick',
        items: [
          'Vote for a new map and player order before the match starts, and move one starting road',
          'Share maps and decks with a link, and edit saved decks',
          'Copy the map of a match you played',
          'The first player gets an extra minute to place',
          'King of the hill shows secret points when there is a tie',
        ],
      },
      {
        about: 'Fixed',
        items: [
          'Trade offers that nobody can fill are refused',
          'Confetti no longer covers the stats at the end of a match',
        ],
      },
    ],
  },
  {
    version: '1.7.0',
    date: '2026-12-29',
    title: 'Custom development cards',
    changes: [
      {
        about: 'Sheep for Brick',
        items: [
          'Eleven new development cards, which the host can add to the deck',
          'Choose how many of each card there are, and save decks to your account',
          'Zoom and move the map, and build by clicking on it',
          'A knight can also move the Rogue',
          'Tokens are counted separately on a 7',
        ],
      },
      {
        about: 'Fixed',
        items: ['A knight played before rolling no longer replays the cards of the last roll'],
      },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-12-28',
    title: 'Trix, watching and better trading',
    changes: [
      { about: 'New game', items: ['Trix, a trick-taking card game for four'] },
      {
        about: 'Every game',
        items: [
          'Everyone readies up before a match',
          'Anyone with the link can watch a match, unless the host turns it off. Not in Moja yet',
        ],
      },
      {
        about: 'Sheep for Brick',
        items: [
          'Trading in one place, with several offers at once',
          'Take back an answer to an offer, and block trades with a player',
          'The game log uses pictures, and awards and robberies are announced',
          'The board shows the bank and the pieces everyone has left',
          'The host can choose the card limit',
          'More stats at the end of a match, such as the numbers rolled',
        ],
      },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-12-28',
    title: 'Longer turns and tidier rooms',
    changes: [
      {
        about: 'Every game',
        items: [
          'Rooms that nobody uses are closed',
          'Matches with a turn timer pause when nobody plays',
        ],
      },
      {
        about: 'Sheep for Brick',
        items: ['Building, trading and development cards add time to your turn'],
      },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-27',
    title: 'Longer Moja matches',
    changes: [
      {
        about: 'Moja',
        items: [
          'Play to a number of points, where the fewest points win',
          'Classic colours, and special cards are white',
          'Point at a card to see what it does',
        ],
      },
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-27',
    title: 'Moja, profiles and friends',
    changes: [
      {
        about: 'New game',
        items: ['Moja, a card game for 2 to 10 players, with house rules and special cards'],
      },
      {
        about: 'Everywhere',
        items: [
          'Profiles with stats and match history',
          'Friends, and inviting them to a room',
          'Upload your own profile picture',
        ],
      },
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-27',
    title: 'Phones',
    changes: [
      {
        about: 'Everywhere',
        items: ['A layout for phones, upright or on their side'],
      },
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-27',
    title: 'Safer accounts',
    changes: [
      {
        about: 'Accounts',
        items: [
          'Sign in with Discord',
          'Confirm your email, and reset a forgotten password',
          'Stronger passwords',
        ],
      },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-27',
    title: 'The game room goes online',
    changes: [
      {
        about: 'Games',
        items: ['Sheep for Brick, with house rules, several maps and a map editor', 'Tic-tac-toe'],
      },
      {
        about: 'Rooms',
        items: ['Public and private rooms with invite links', 'Pause a match and resume it later'],
      },
    ],
  },
];

export const { version } = releases[0];
