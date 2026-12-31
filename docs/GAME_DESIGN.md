# Game design

**Loop:** spot a threat, pick a word, type it under pressure, see it fall, choose again.

## Typing rules

- The first letter locks the nearest zombie whose word starts with it. Only that one takes shots.
- Letters that turn out to spell another word move the lock. Typing `co` with `cat` locked and `cow` on the road goes to `cow`. A letter that fits neither is a mistake and never moves the lock.
- Same word twice: the nearest first.
- Backspace releases the lock, Enter fires the shockwave (25 correct letters), Esc pauses. Held keys and shortcuts are ignored.
- **WPM** is letters / 5 / minutes, timed between key presses. Finding the next word counts; gaps over 2.5 s are cut. Before this change time between words was free, so speeds read higher.
- **Points** = letters x difficulty x accuracy x (1 + WPM / 100).

## Zombies

| Type | Speed | Word | Damage |
| --- | --- | --- | --- |
| Walker (3 looks) | 1 | medium | 1 |
| Runner | 1.45 | 3-4 letters | 0.6 |
| Brute | 0.75 | 7-9 letters | 1.5 |

Look, walk and death style come from the zombie's id and change nothing in the rules.

## Difficulty

Simulated typist: 96% accurate, 0.35 s to find each target. Share of ten-zombie rounds won (30 rounds each):

| | 20 wpm | 40 wpm | 60 wpm | 80 wpm |
| --- | --- | --- | --- | --- |
| Easy | 100% | 100% | 100% | 100% |
| Medium | 10% | 100% | 100% | 100% |
| Hard, before | 0% | 0% | 0% | 100% |
| Hard, now | 0% | 0% | 97% | 100% |

Hard shows two words at once, but the space between zombies did not grow with them. Now words over seven letters get proportionally more room. Speeds are unchanged.

Endless waves, average wave reached (6 runs each):

| | 20 wpm | 40 wpm | 60 wpm | 80 wpm |
| --- | --- | --- | --- | --- |
| Easy | 4.5 | 10.3 | 18.3 | 41+ |
| Medium | 2.0 | 5.5 | 8.0 | 11.7 |
| Hard | 1.0 | 2.0 | 3.0 | 4.0 |

This is a model. Whether it is fun needs people.
