# HER GAZE
### Reclaiming the Perspective. A Cinema of Her Own.

![Project Status](https://img.shields.io/badge/Status-Active-gold?style=flat-square)
![License](https://img.shields.io/badge/License-Personal-black?style=flat-square)

**HER GAZE** is a cinematic portfolio and digital archive dedicated to exploring film history through the lens of female experience and revolutionary cinematic language. Born from a desire for "another truth," this project rejects singular, male-centric narratives in favor of the messy, the fluid, and the unruly.

---

## 📽️ The Mission
This project is not merely a list; it is an archaeology of perspective. We celebrate cinema that champions *Her Gaze*—not simply as a matter of gender, but as a fundamental shift in how we observe and are observed.

## 🎞️ Curated Themes
The archive is organized into high-impact thematic collections:
- **A Christmas of Her Own**: From Christmas Eve to the New Year (holiday special).
- **Maternal Bonds**: The origin and the odyssey.
- **The Unruly Woman**: Not here to be liked, but to be seen.
- **Domestic Battlegrounds**: The hidden frontlines of subtle resistance.
- **Reclaiming the Body**: Moving from passive object to active subject.

## 🛠️ Technology
Built with a focus on premium editorial aesthetics and smooth interactivity:
- **Core**: Semantic HTML5 & Vanilla JavaScript.
- **Aesthetics**: One stylesheet, `style.css`, for every page. Two typefaces only: Imbue for titles and names, Instrument Sans for everything else (Chinese uses the visitor's own system sans). Text sizes are the variables at the top of the file.
- **Data**: A static `movies.js` file, exported from Airtable.
- **UX**: A full-screen film viewer, and layouts for phone, tablet and desktop.
- **Motion**: Sections, films and pages dissolve into each other, and a picture travels to its new place. This uses the browser's own View Transitions, with no library. Older browsers change without the travelling pictures, and visitors who have asked their system to reduce motion see none of it. The timings are under "Motion" in `style.css`.

### Colour
Every page uses the same dark wine background and warm white text. A film's own page takes its background from the main colour of its poster, worked out in the browser by `posterGround()` in `site.js`, so new films need no extra step. The women who make films are seen in black and white. The films themselves are in colour: their stills and posters share one soft grade (`--toned` in `style.css`), and show their full colours when they are pointed at or opened. The posters under Recommended Films are always in full colour. The colours are the variables at the top of `style.css`: change `--ground` and `--ink` to recolour the whole site.

## ✏️ Updating the Films
The site only reads `movies.js`.

### Add a film
Open [`add.html`](https://brookell.github.io/her-gaze/add.html) (or click **Add film** in edit mode) and follow the four steps: poster, film, place, publish.

- The poster is scaled down for the web and named after the film. The film goes into the library at its year, and to the front of Recommended Films if you choose that.
- Typing a title, in English or Chinese, looks the film up on [Wikidata](https://www.wikidata.org) and offers to fill in the director and the year. The description is yours to write.
- **Publish** puts the poster and the new `movies.js` on `main` in one commit. The first time, it asks for a GitHub fine-grained token for this repository only, with *Contents: read and write*. The token is sent to GitHub and nowhere else. It is kept in your browser if you tick the box, and never written to a file. Without a token, the page gives you the two files to upload by hand.
- An unfinished film stays in your browser until it is published.

### Change or reorder films
Open the site with `?edit` at the end of the address, make changes, click **Export movies.js**, and replace the file in this folder. Changes stay in your browser until you do this.

### From Airtable
Edit the `Films` table, then run the export with a read-only token. Never write the token into a file in this repository.
```bash
AIRTABLE_TOKEN=your_token python3 scripts/sync_airtable.py
```
The export overwrites `movies.js`, so films added in the browser are lost unless they are in Airtable too.

## 📬 From the Creator
> "This space is a personal archive, a curated collection of films and moments that have shaped how I see the world. It is an invitation to look through my lens, and I hope you find something here that resonates with you."

---

## 🚀 Deployment
This project is optimized for **GitHub Pages**. 
To view the live version, simply visit the repository settings and enable the Pages feature from the `main` branch.

---
© 2026 HER GAZE PROJECT ｜ BROOKE
