# Law Scholar's Desk 5.10 (beta)

Folio formats Word manuscripts and proposes citation corrections in the browser.
Open Folio.html in a current version of Chrome or Edge. File processing takes
place on your device and exports a separate Word copy. Review the results in Word.

Edit the source files and run `python3 build.py` to rebuild Folio.html. The build also
writes `docs/index.html`, which GitHub Pages publishes at https://trpo1978.github.io/law-scholars-desk/.
The build uses Python’s standard library. The standalone HTML contains the
application’s scripts and styles. The source index.html is the build template.

## Tests

`tests/` holds acceptance tests and the Word fixtures they use. To run them:

    cd tests
    npm install
    node run-tests.js

Run the tests before every rebuild. All of them should pass.
