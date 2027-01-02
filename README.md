# CW Companion

Morse keyer and practice drills in the browser. Built with Vite, React and TypeScript.

    npm install
    npm run dev     # open the printed URL in Chrome
    npm test        # scoring and Morse table checks

- **Keyer**: VBand adapter or Pico clone. Left Ctrl or `[` = dit, Right Ctrl or `]` = dah. Iambic A or B, or straight key, with sidetone and a live decoder. When you hand over (K, KN, SK, `?`) or stop for 5 s, the line folds into a history below and you start a new one.
- **Scales**: the CW Academy daily sending scales (warm up, exercise or drill), all on screen. Key your way through; get a group wrong and you pause, then send it again. Finish one and you get a score (10 × WPM × accuracy), kept in the browser with a chart of your runs per scale.
- **Read & type**: endless text scrolls in from the right at the set WPM. Type it or key it. Letters turn green or red as you go, with live overall accuracy, accuracy over the last 50 characters, WPM and trouble letters. Press Enter to stop.
- **Copy by ear**: random words are played in Morse at the set WPM, with Farnsworth spacing. Type what you hear, then press Enter.
- **Radio**: a CW transceiver on 160–10 m with a VFO, waterfall, S-meter (power out while you send), adjustable QSK delay, filters, AGC, band noise and fading. Stations call CQ, work each other, answer `QRL?`, and answer your CQ or your call, then run a basic QSO and log it. They come down to your speed, answer `NAME?` or `QTH?`, miss things when you're weak, and remember you next time. During the weekly CWops tests (CWT: Wednesday 1300 and 1900 UTC, Thursday 0300 and 0700 UTC) the contest crowd turns up and swaps names and numbers. RIT lets you follow a caller who's off your frequency. Pick a rig style (IC-7300, IC-7100, FT-891, KX2 or QMX) to make it look and work more like yours; only the standard one and the IC-7300 have a waterfall, so on the others you find stations by ear. On the KX2 you can click the filter graph, the RF scale or CW on the display, then turn the wheel to change it. The IC-7300's screen works by touch too: digits, FIL2, the grey arrow (power, speed, pitch), and the scope's SPAN, HOLD, CENT/FIX and EXPD/SET. Signal levels, band openings, skip and noise come from your grid square, your power, the time of day and live solar data from NOAA (SFI, K).

The pixel fonts on the LCD rigs are drawn in `scripts/fonts.py`, which says how to rebuild them.

If your adapter sends other keys, change `DIT`/`DAH` in `src/keyer.ts`.
