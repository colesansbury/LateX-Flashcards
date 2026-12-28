# LateX-Flashcards

<img src="logo/maths-flashcards-logo.svg" alt="Maths flashcards logo" width="120">

A flashcard app for maths revision. Type maths the ordinary way, such as `x^2` or `int_0^1 x^2 dx`, and it is drawn as LaTeX while you type.

- Organise cards into modules and subsections, and drag them into any order.
- Choose the subsections to revise, type your answer, then flip the card to compare. Missed cards come up again through spaced repetition.
- Give a module an exam date to see a countdown.
- Open a chat with Claude about the card you are on.

## Files

| Path | What it holds |
| --- | --- |
| `app/index.html` | The page and its dialogs |
| `app/app.js` | Modules, cards, revision, the Claude chat and saving |
| `app/math.js` | Turns ordinary typing into LaTeX |
| `app/styles.css` | The blackboard styling |
| `logo/` | The logo as SVG and PNG |

## Running it

The app runs as an artifact in Claude, which provides sign-in, card storage and the chat. There is no build step.

To look at it on your own computer:

```sh
cd app
python3 -m http.server 8000
```

Then open http://localhost:8000. Outside Claude, cards are not saved and the chat is not available. The page loads KaTeX and its font from the web, so it needs an internet connection.

Changes made here do not reach the app in Claude until it is published again. Flashcards are stored in the Claude account of the person using the app, not in this repository.
