/**
 * Original tunes written for Sparkwheel. Each token is one 16th note:
 * a note name starts a note, "-" holds it, "." is silence. Bars are split by "|".
 * Chords are one token per bar (or two, split by "/").
 */
export const SONGS = {
  menu: { bpm: 112, swing: 0.12, kit: 'pop', bass: 'round', comp: 'keys', lead: 'bell',
    chords: ['F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'G', 'Dm', 'G', 'Em', 'Am', 'Dm', 'F', 'G', 'G'],
    bassPat: 'R . . R . . 5 . R . . 8 . 5 . .',
    melody: 'A4 - . C5 - . E5 - D5 - C5 . A4 - . . | B4 - . D5 - . G5 - . . D5 - B4 - . . | G4 - . B4 - . E5 - D5 - B4 . G4 - . . | C5 - - - . . A4 . C5 . E5 - - - . . | A4 - . C5 - . E5 - F5 - E5 . C5 - . . | D5 - . B4 - . D5 - G5 - . . A5 - . . | G5 - - - E5 - . . C5 - . . E5 - . . | D5 - - - - - . . . . G4 . A4 . B4 . | F5 - . D5 . A4 . . D5 - . F5 . A5 - . | G5 - . D5 . B4 . . D5 - . G5 . B5 - . | B5 - A5 - G5 - E5 - . . G5 - E5 - . . | C5 - . E5 - . A5 - - - . . G5 - E5 - | F5 - . D5 . A4 . . D5 - . F5 . A5 - . | A5 - G5 - F5 - C5 - . . A4 - C5 - . . | D5 - - . D5 - - . G5 - - . B5 - - . | G5 - - - - - - - . . . . . . . .' },
  coast: { bpm: 138, swing: 0, kit: 'ska', bass: 'walk', comp: 'skank', lead: 'steel',
    chords: ['G', 'G', 'C', 'D', 'G', 'Em', 'C', 'D', 'C', 'D', 'Bm', 'Em', 'Am', 'D', 'G', 'D'],
    bassPat: 'R . . . 3 . . . 5 . . . 6 . 5 .',
    melody: 'D5 . B4 . D5 . G5 - . . E5 - D5 . B4 . | D5 . B4 . D5 . A5 - . . G5 - E5 . D5 . | E5 . C5 . E5 . G5 - . . A5 - G5 . E5 . | F#5 - - . A5 - - . D5 - - - . . . . | D5 . B4 . D5 . G5 - . . B5 - A5 . G5 . | E5 . G5 . B5 . G5 - . . E5 - G5 . B4 . | C5 . E5 . G5 . E5 . C5 . E5 . A5 . G5 . | F#5 - E5 - D5 - . . A4 . B4 . C5 . D5 . | E5 - - - G5 - - - C6 - - B5 - - A5 - | A5 - - - F#5 - - - D5 - . . F#5 - A5 - | B5 - - A5 - - F#5 - D5 - . . F#5 - . . | G5 - - - E5 - - - B4 - . . E5 - G5 - | A5 . G5 . E5 . C5 . A5 . G5 . E5 . C5 . | D5 . F#5 . A5 . C6 . B5 . A5 . F#5 . D5 . | G5 - - . D5 - . . B4 - . . G4 - . . | A4 . B4 . C5 . C#5 . D5 - . . . . . .' },
  city: { bpm: 136, swing: 0, kit: 'four', bass: 'pump', comp: 'arp', lead: 'saw',
    chords: ['F#m', 'D', 'A', 'E', 'F#m', 'D', 'A', 'E', 'D', 'E', 'F#m', 'A', 'D', 'E', 'C#m', 'C#'],
    bassPat: 'R . R . R . R . R . R . R . R .',
    melody: 'C#5 - - - - - A4 - B4 - - C#5 - - . . | D5 - - - - - C#5 - A4 - - F#4 - - . . | E5 - - - - - C#5 - A4 - - B4 - - C#5 - | B4 - - - - - - - . . G#4 - A4 - B4 - | C#5 - - - - - A4 - B4 - - C#5 - - E5 - | F#5 - - - - - E5 - D5 - - A4 - - . . | C#5 - - E5 - - A5 - - - G#5 - E5 - C#5 - | B4 - - - E5 - - - G#5 - - - . . . . | F#5 . F#5 . A5 - . . F#5 . E5 . D5 - . . | G#5 . G#5 . B5 - . . G#5 . F#5 . E5 - . . | A5 - - G#5 - - F#5 - - - C#5 - . . . . | E5 - - C#5 - - A4 - - - C#5 - E5 - . . | F#5 . F#5 . A5 - . . F#5 . A5 . D6 - . . | B5 . B5 . G#5 - . . E5 . G#5 . B5 - . . | C#6 - - - - - B5 - G#5 - - - E5 - - - | F5 - - - G#5 - - - C#6 - - - . . . .' },
  forest: { bpm: 126, swing: 0.1, kit: 'hand', bass: 'round', comp: 'marimba', lead: 'flute',
    chords: ['Dm', 'C', 'G', 'Dm', 'Dm', 'F', 'C', 'Dm', 'Bb', 'C', 'Am', 'Dm', 'Bb', 'F', 'C', 'A'],
    bassPat: 'R . . R . . R . 5 . . 5 . . 8 .',
    melody: 'D5 - - E5 - - F5 - A5 - - - G5 - F5 - | E5 - - C5 - - G4 - . . C5 - E5 - . . | D5 - - B4 - - D5 - G5 - - - F5 - E5 - | D5 - - - - - - - . . A4 - C5 - . . | D5 - - E5 - - F5 - A5 - - - C6 - A5 - | C6 - - A5 - - F5 - . . A5 - G5 - F5 - | E5 - - G5 - - C5 - . . D5 - E5 - . . | D5 - - - - - - - - - . . . . . . | F5 - D5 - F5 - Bb5 - - - A5 - G5 - F5 - | G5 - E5 - G5 - C6 - - - Bb5 - A5 - G5 - | A5 - - - E5 - - - C5 - . . E5 - . . | F5 - - - D5 - - - A4 - . . D5 - . . | F5 - D5 - F5 - Bb5 - - - C6 - Bb5 - A5 - | A5 - - - C6 - - - F5 - . . A5 - . . | G5 - E5 - C5 - E5 - G5 - - - . . . . | A5 - - - G5 - - - E5 - - - C#5 - - -' },
  volcano: { bpm: 152, swing: 0, kit: 'rock', bass: 'gallop', comp: 'stab', lead: 'brass',
    chords: ['Em', 'Em', 'F', 'Em', 'Em', 'G', 'F', 'B', 'Am', 'Em', 'F', 'G', 'Am', 'C', 'B', 'B'],
    bassPat: 'R . R R R . R R R . R R 8 . 7 .',
    melody: 'E5 - . B4 . . E5 - F5 - E5 . D5 . B4 . | E5 - . B4 . . E5 - G5 - F5 . E5 . D5 . | F5 - . C5 . . F5 - A5 - G5 . F5 . C5 . | E5 - - - - - . . B4 . D5 . E5 . . . | E5 - . B4 . . E5 - G5 - A5 . B5 . . . | B5 - A5 . G5 - D5 - . . G5 - . . B5 - | C6 - B5 . A5 - F5 - . . A5 - . . C6 - | B5 - - - - - - - F#5 - - - D#5 - - - | C6 - - - A5 - - - E5 - . . A5 - B5 - | B5 - - - G5 - - - E5 - . . . . . . | A5 - - - F5 - - - C5 - . . F5 - G5 - | G5 - - - B5 - - - D6 - . . . . . . | C6 . A5 . E5 . A5 . C6 . A5 . E6 - . . | E6 - D6 - C6 - G5 - E5 - . . G5 - . . | F#5 . D#5 . F#5 . B5 . D#6 - - - B5 - - - | B5 - A5 - F#5 - D#5 - B4 - . . . . . .' },
  podium: { bpm: 124, swing: 0.08, kit: 'pop', bass: 'round', comp: 'keys', lead: 'brass',
    chords: ['C', 'F', 'G', 'C', 'Am', 'F', 'G', 'C'],
    bassPat: 'R . . R . . 5 . R . . 8 . 5 . .',
    melody: 'G4 . G4 G4 C5 - - - E5 - - - G5 - - - | A5 - - G5 - - F5 - C5 - - - F5 - - - | G5 - - F5 - - D5 - B4 - - - D5 - - - | E5 - - - - - C5 - G4 - . . . . . . | C5 . C5 C5 E5 - - - A5 - - - C6 - - - | C6 - - A5 - - F5 - A5 - - - C6 - - - | B5 - - A5 - - G5 - D5 - G5 - B5 - D6 - | C6 - - - - - - - . . . . . . . .' },
};
