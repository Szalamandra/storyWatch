---
name: change-backup-format
description: Change what Storywatch stores or backs up without losing anyone's walks. Use before any change to src/formats/backup.js, src/formats/walk.js, src/library/libraryStore.js, a stored field, an allowed value or limit, or a preference that backups contain.
---

# Change the backup or storage format

**Source control is the user's job.** Do not run any git command, not even `git status` or `git diff`, and do not use GitHub. Work only from the files in the repo.

People keep backup files for years, and a phone may still hold an old database. Both must keep working. Backups reuse the walk schema, so a stricter rule in `walk.js` can also make old backups unreadable.

There are four separate versions: walk file (`WALK_VERSION`), backup (`BACKUP_VERSION`), database (`VERSION` in `libraryStore.js`) and app release. Raise only the ones that change.

## Does the backup version change?

- **No**, if every existing backup still passes and older apps may ignore the difference, such as a new optional field.
- **Yes**, if a field is renamed, removed, newly required or means something else. Older apps then refuse the file with a clear message instead of restoring it wrongly.

`z.object` leaves out fields it does not know. A new stored field that is missing from the schema is lost on restore without an error.

## Steps

1. Never edit an existing `tests/fixtures/backup-v*.json`.
2. Raise `BACKUP_VERSION` and add `UPGRADES[<old version>]`, a function that returns the backup in the next version. It must not guess facts.
3. Export a library with the new version and save it as `tests/fixtures/backup-v<new>.json`: made-up content only, a shared stop, a local edit, a walk without a route.
4. In `tests/unit/backup.test.js`, test that **every** sample restores.
5. If the database changes, raise `VERSION` in `libraryStore.js` and add a step to `upgrade` that keeps existing data. The steps run in order from `oldVersion`.
6. Update section 5 of `docs/PLAN.md`. If the walk file changed, run `npm run check-walk -- --schema`.
7. Run `npm test`, `npm run test:e2e` and `npx playwright test -c tests/android backup`.

## Report

Say which versions changed, which old samples were restored, and what older apps do with a new file.
