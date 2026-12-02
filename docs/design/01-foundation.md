# Version 1 · Contributor lookup

## Experience

Dify Contributor Plaza is a web-based figurine studio for contributors to `langgenius/dify`. The entry screen follows the first-contribution idea from OpenDAL. A GitHub handle brings up the person's earliest indexed contribution and links to the original record. The workspace is a full-width 3D experience with no collectible card.

## Visual direction

Use the Dify wordmark from the supplied Design Kit. The main ink is midnight blue, the signature color is Dify blue `#0033FF`, and light periwinkle carries the studio background. Use a clean sans serif and leave room around the search form.

## Data contract

Compare public issues and pull requests by creation time and GitHub-attributed commits on the default branch by author timestamp. Keep the earliest record and break ties consistently. Discussion comments and reviews are outside the index. The GitHub Actions workflow defines the repository, creates a static snapshot and builds the website. A live GitHub lookup supports new contributors and local development.

## Acceptance

- A valid GitHub handle shows the linked earliest record with its type, title, and date.
- Missing accounts, missing contributions, and GitHub errors have distinct states.
- The foundation runs locally with a Three.js preview and builds under a relative path.
- Design specifications live in this directory and precede the code for each version.
