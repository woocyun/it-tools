# FIGlet test results

These files are from the regression tests of [FIGlet 2.2.5](https://github.com/cmatsuoka/figlet/tree/2.2.5/tests),
unchanged, under FIGlet's New BSD licence (see `LICENSE` here). `figlet.test.ts` draws the same input with the bundled
fonts and compares the result with what the real `figlet` command printed:

| File | FIGlet command |
| --- | --- |
| `res002.txt` | `figlet -f <font> < input.txt` for each of FIGlet's fonts in turn |
| `res003.txt` | `figlet < longtext.txt` |
| `res009.txt` | `figlet -k < input.txt` (fitting) |
| `res010.txt` | `figlet -W < input.txt` (full width) |
| `res011.txt` | `figlet -o < input.txt` (smushing forced on) |
| `res022.txt` | `figlet -w5 < input.txt` (a line narrower than the letters) |

`figlet`'s default width is 80 columns and it writes at most one fewer per line, so these are drawn with `maxWidth: 79`
(and 4 for `-w5`).
