# Perennial

A period tracker where your cycle grows a garden. Log a day, and a plant grows. Your mood picks the flower.

![The Perennial garden on day 17, with tulips, sunflowers and lavender under a pink sky](images/garden.jpg)

## What it does

- Grows one plant for each day you log
- Changes the sky and weather as you move through your cycle
- Tracks flow, mood, energy, symptoms and notes
- Guesses your next period as a range of dates
- Points out symptoms that keep showing up around the same day
- Saves every finished cycle as its own little garden
- Brings a new animal to visit each day, and saves the ones you meet
- Gives each person their own login and private data

## What the garden means

| In the garden | What it means |
|---|---|
| Sunflower | Joyful |
| Lavender | Calm |
| Tulip | Tender |
| Bluebell | Low |
| Thistle | Stormy |
| Fern | Meh |
| Taller plant | More energy |
| Red berries | Flow. More berries means heavier flow |
| Mushrooms | Symptoms, up to three |

The seasons follow your cycle: rain during your period, fresh green after it, full bloom around ovulation, and falling leaves before the next one.

## Learn more

- [Screens](docs/screens.md): every screen and what it is for
- [Features](docs/features.md): what the app does and how each part works
- [Inception deck](docs/inception-deck.pdf): why this project exists and where it is going
- [Screen board](docs/screens/board.png): all the screens in one picture

## Try it

You need [Node.js](https://nodejs.org) 24 or newer. There is nothing else to install.

To look around a garden that is already full:

```
npm run demo
```

Open http://localhost:3000 and log in as `demo` with the password `demo-garden`. Nothing you change in the demo is saved.

To start your own garden:

```
npm start
```

Open http://localhost:3000 and make an account.

## Run the tests

```
npm test
```

## Where things are

| Folder | What is inside |
|---|---|
| public | The page, the garden drawings and the cycle math |
| server | Logins, saving days and the database |
| scripts | The demo garden |
| docs | The screens, features and inception deck |
| tests | Checks for the cycle math, logins and privacy |

## Your data

- Days are saved in a file called `data/perennial.db` on the computer running the app. Git ignores that folder, so it never goes to GitHub.
- Passwords are scrambled before they are saved.
- There are no ads, no trackers and no other companies involved.
- You can download or delete everything from Settings.
- Notes and days are not scrambled in the database, so whoever runs the server could read them.
- There is no email on file, so a forgotten password can't be reset.

## Putting it online

Right now the app runs on your own computer. For other people to log in, it needs a host that runs Node.js, keeps files between restarts and uses HTTPS. Set `NODE_ENV` to `production`, and set `DATABASE_FILE` to a place the host keeps.

## Fonts

The name uses Leckerli One. Headings use Delius Swash Caps, and everything else uses Delius. All three are free to share under the SIL Open Font License. Their licenses are in `public/fonts`.

## Good to know

Dates are estimates. Please don't use them as birth control or medical advice.
