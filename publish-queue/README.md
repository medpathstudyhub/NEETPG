# MEDPATH question-bank publish queue

The Admin page can export one subject as a JSON package. Upload that file here using the matching filename:

- `publish-queue/anatomy.json`
- `publish-queue/physiology.json`
- and so on, matching the subject selected in GitHub Actions.

Then open **Actions → Publish MEDPATH subject question bank**, select the same subject, and run the workflow. The workflow validates the package, appends only new questions to the matching `questions/<subject>.js` file, preserves existing records, removes the queue file in its proposed changes, and opens a Pull Request. Review and test that PR before merging.

Do not put credentials or tokens in these JSON files. This folder is only for temporary question data awaiting review.
