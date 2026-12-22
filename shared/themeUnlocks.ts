// The achievement that unlocks each theme (all but the original): its name and what to do. The
// checks are in server/src/achievements.ts; the words are here so the app can always say how to
// unlock a theme, even when it can't reach the server.
export const THEME_UNLOCKS: Record<string, { name: string; description: string }> = {
  circus: { name: 'Go big', description: 'Find 25 words on a 5×5 board.' },
  groovy: { name: 'Far out', description: 'Score 40 points on one board.' },
  deco: { name: 'High society', description: 'Find seven words of 5+ letters on one board.' },
  manuscript: { name: 'Illuminated', description: 'Find a word of 8+ letters. Any board, any timer, even none.' },
  silent: { name: 'Seen and not heard', description: 'Find a word with a silent letter, like KNEE or LAMB, on 5 boards.' },
  synthwave: { name: 'Outrun the clock', description: 'Find 15 words on a 1:30 board.' },
  arcade: { name: 'Insert coin', description: 'Score 20 points within one minute.' },
  western: { name: 'High noon', description: 'Find four words in the first 15 seconds.' },
  steampunk: { name: 'Clockwork', description: 'Find 7 words in every minute of a 3:00 game.' },
  chalk: { name: 'Pop quiz', description: 'Find a word of 7+ letters on 5 boards.' },
  terminal: { name: 'No bugs', description: 'Get 25 words right in a row on one board.' },
  tiki: { name: 'Island time', description: 'Find 60 words on a 5×5 board. Any timer, even none.' },
  retropc: { name: 'No error messages', description: 'Find 30 words with no wrong tries. Any timer, even none.' },
  pocket: { name: 'Batteries not included', description: 'Find 10 or more words on 50 random boards with a timer.' },
  scrapbook: { name: 'Bits and pieces', description: 'Find words that start with 11 different letters on one board.' },
  comic: { name: 'KAPOW!', description: 'Find six words within 10 seconds.' },
  diner: { name: 'The full menu', description: 'Find five each of 3-, 4- and 5-letter words on one board.' },
  haunted: { name: 'Thirteenth floor', description: 'Find a spooky word, like GHOST or BAT, on 13 boards.' },
  airmail: { name: 'Rain or shine', description: 'Play the daily board 14 days in a row.' },
};
