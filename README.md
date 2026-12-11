# 🗺️ Mapty: Workout Tracker

A map-based workout tracker built with vanilla JavaScript and Leaflet. Click anywhere on the map to log a running or cycling workout, and the app calculates your pace or speed automatically.

**🔗 Live demo:** https://dekunle013.github.io/mapty-workout-tracker/

![Mapty screenshot](mapty-screenshot.png)

## Features

- Click the map to log a **running** or **cycling** workout at that location
- **Pace** (min/km) and **speed** (km/h) calculated automatically
- **Edit** a workout's distance, duration and cadence/elevation, with pace or speed recalculated
- **Delete** a single workout, or **delete all** (the button appears once you have several workouts)
- Workouts and their map pins are **saved in localStorage** and restored on reload
- Click a workout in the list to **pan the map** to its pin
- The map **zooms to fit all your workouts** on load
- Input validation with **toast messages** for errors and confirmations

## Built With

- HTML5 and CSS3
- Vanilla JavaScript (ES modules)
- [Leaflet](https://leafletjs.com/) for the interactive map
- OpenStreetMap tiles
- Browser Geolocation API

## What I Practiced

- **ES6 classes and inheritance:** `Running` and `Cycling` extend a `Workout` parent class
- **Private fields and methods** (`#map`, `#workout`, `#markers`) and the `App` class as the app architecture
- **`this` and `bind`:** keeping `this` correct in event handlers and callbacks
- **Event delegation:** one listener on the workout list handles move, edit and delete clicks
- **Working with browser APIs:** Geolocation and localStorage (including restoring the prototype chain after `JSON.parse`)
- **Array and `Map` methods:** `find`, `filter`, `map`, `every`, `forEach`
- **DOM manipulation:** rendering cards, toggling classes, building HTML from templates

## Running It Locally

1. Clone the repo:
   ```bash
   git clone https://github.com/Dekunle013/mapty-workout-tracker
   ```
2. Open the folder in VS Code and start it with **Live Server** (or any local server).
3. Allow the location prompt in your browser.

**Notes:**

- Geolocation only works on `localhost` or `https://`, not on a plain `http://` address or when the file is opened directly.
- Leaflet loads from a CDN through an import map in `index.html`, so you need an internet connection and nothing to install.
- Location accuracy on a laptop can be rough (it estimates from Wi-Fi and IP). On a phone with GPS it is much more accurate.

## Possible Improvements

- Sort workouts by distance, duration or date
- Draw lines and shapes for routes instead of single points
- Replace the built-in `confirm()` dialogs with custom confirmation boxes
- Reverse geocoding to show a place name in each workout

## Credits

Based on the Mapty project from [Jonas Schmedtmann's JavaScript course](https://www.udemy.com/course/the-complete-javascript-course/). I built the extra features (edit, delete, delete all, restoring objects from localStorage, fit-all-workouts and toast messages) myself.
