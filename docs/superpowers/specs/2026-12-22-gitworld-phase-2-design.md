# GitWorld Phase 2: from showcase to product

Status: built. Madhesh asked for the remaining phases to be completed in one go. Choices below are the author's and open to change.

## Intent
Someone who has never used Git can finish the game and then use Git at work, including the parts tutorials skip: undoing mistakes and working with other people.

## What gets built
1. **Do, don't scroll.** Every lesson ends with a task in the simulator or a question. Finishing it is what completes the lesson. "Show me how" is always available, so nobody is stuck.
2. **More of Git:** `stash`, `tag`, `cherry-pick`, `revert`, `reflog` and `HEAD@{n}`, interactive rebase with a visual editor, and a remote that other people push to.
3. **Two new lands.** Remote Harbor: fetch, pull, refused pushes and pull requests with a reviewer. Lighthouse Point: stash, revert, cherry-pick and recovering lost work. They are new lands, not extra lessons in old ones, so nobody's cleared land reopens.
4. **A coach.** After repeated failures it reads the repository and says what is wrong. It is free; the paid hints stay.
5. **Practice.** Finished lessons come back after 1, 3, 7, 16 and 35 days. Anything missed comes back the next day. No XP, so it cannot be farmed.
6. **Sandbox.** A free terminal and graph with a few starting points.
7. **Product basics:** privacy page, delete my data, reset guest progress, an error page, and the Firebase upgrade that clears the remaining advisories.

## Left out, and why
- Leaderboard: XP is still written by the browser.
- Sound, email reminders, payments: nothing yet shows a need.

## Compatibility
- Nobody loses XP or badges. Players who already finished keep "Master trial: won" and gain a new land to clear.
- Saves gain one field, `review`. The published rules already accept it. Deleting a save needs a one-line rule change, so the rules must be published again.

## Done means
- New commands match real Git in the comparison tests, including a second clone acting as the teammate.
- Every lesson task is solvable by its own "show me" steps, tested.
- Browser tests cover a task-completed lesson, the pull-request challenge, practice and data deletion for guests.
